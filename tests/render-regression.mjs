import { chromium } from 'playwright';
import fs from 'node:fs';

const source = fs.readFileSync('index.html', 'utf8');
const moduleMatch = source.match(/<script type="module">([\s\S]*?)<\/script>/);
if (!moduleMatch) throw new Error('Script principal do jogo não encontrado.');
const moduleSource = moduleMatch[1].replace(/^\s*import \* as THREE from ['"]three['"];?\s*/, '');
try { new (Object.getPrototypeOf(async function () {}).constructor)(moduleSource); }
catch (error) { console.error('JavaScript syntax check:', error.stack || error); throw error; }

const failures = [];
const pageErrors = [];
fs.mkdirSync('test-results', { recursive: true });
const saveCanvas = (audit, path) => {
  if (!audit.canvasPng) { failures.push(path + ': captura WebGL indisponível: ' + (audit.canvasImageError || 'sem imagem')); return; }
  fs.writeFileSync(path, Buffer.from(audit.canvasPng.split(',')[1], 'base64'));
  delete audit.canvasPng;
};

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-certificate-errors']
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => pageErrors.push(error.stack || error.message));
  page.on('console', message => {
    if (message.type() === 'error') pageErrors.push(`${message.text()} @ ${JSON.stringify(message.location())}`);
  });

  await page.goto('http://127.0.0.1:4173/?test=1', { waitUntil: 'load', timeout: 120000 });
  try { await page.waitForFunction(() => !!window.__blockcraftTest, null, { timeout: 30000 }); } catch (error) { console.error('Bootstrap errors:', pageErrors); throw error; }

  const inventoryStacksAudit = await page.evaluate(() => window.__blockcraftTest.auditInventoryStacking());
  if (!inventoryStacksAudit.split || !inventoryStacksAudit.totalPreserved || !inventoryStacksAudit.empty || inventoryStacksAudit.stackLimit !== 64) failures.push('O inventário não divide corretamente quantidades em pilhas de até 64: ' + JSON.stringify(inventoryStacksAudit));
  console.log('Inventory stacking regression:', JSON.stringify(inventoryStacksAudit));
  const inventoryOpenAudit = await page.evaluate(() => window.__blockcraftTest.auditInventoryOpen());
  if (!inventoryOpenAudit.complete) failures.push('O ciclo de abrir, renderizar, navegar e fechar o inventário falhou em sobrevivência ou criativo: ' + JSON.stringify(inventoryOpenAudit));
  console.log('Inventory open/render regression:', JSON.stringify(inventoryOpenAudit));
  await page.setViewportSize({ width: 390, height: 844 });
  const inventoryMobileAudit = await page.evaluate(() => window.__blockcraftTest.auditInventoryOpen());
  if (!inventoryMobileAudit.complete) failures.push('O inventário não funciona integralmente no layout móvel: ' + JSON.stringify(inventoryMobileAudit));
  console.log('Inventory mobile regression:', JSON.stringify(inventoryMobileAudit));
  await page.setViewportSize({ width: 1440, height: 900 });

  const pointerLockPrep = await page.evaluate(() => window.__blockcraftTest.prepareInventoryPointerLockTest());
  if (!pointerLockPrep.ready) failures.push('Não foi possível preparar o teste real de Pointer Lock: ' + JSON.stringify(pointerLockPrep));
  else {
    await page.click('body > canvas');
    await page.waitForFunction(() => { const state=window.__blockcraftTest.inventoryPointerLockState(); return state.pointerLocked&&state.locked; }, null, { timeout: 15000 });
    await page.keyboard.press('e');
    await page.waitForFunction(() => { const state=window.__blockcraftTest.inventoryPointerLockState(); return state.inventoryOpen&&!state.pointerLocked&&!state.locked&&state.visible; }, null, { timeout: 10000 });
    const pointerLockOpen = await page.evaluate(() => window.__blockcraftTest.inventoryPointerLockState());
    if (!pointerLockOpen.notOccluded || !pointerLockOpen.pauseHidden || !pointerLockOpen.hudVisible || !pointerLockOpen.crosshairHidden || pointerLockOpen.gridSlots < 27) failures.push('A abertura real com Pointer Lock não exibiu o inventário corretamente: ' + JSON.stringify(pointerLockOpen));
    console.log('Inventory real pointer-lock open regression:', JSON.stringify(pointerLockOpen));

    await page.keyboard.press('Escape');
    await page.waitForFunction(() => { const state=window.__blockcraftTest.inventoryPointerLockState(); return !state.inventoryOpen&&state.pointerLocked&&state.locked&&!state.visible; }, null, { timeout: 10000 });
    const pointerLockEscapeClose = await page.evaluate(() => window.__blockcraftTest.inventoryPointerLockState());
    if (!pointerLockEscapeClose.pauseHidden || !pointerLockEscapeClose.hudVisible) failures.push('Fechar o inventário com ESC não devolveu o controle ao jogo: ' + JSON.stringify(pointerLockEscapeClose));
    console.log('Inventory real pointer-lock ESC close regression:', JSON.stringify(pointerLockEscapeClose));

    await page.keyboard.press('e');
    await page.waitForFunction(() => { const state=window.__blockcraftTest.inventoryPointerLockState(); return state.inventoryOpen&&!state.pointerLocked&&!state.locked&&state.visible; }, null, { timeout: 10000 });
    await page.keyboard.press('e');
    await page.waitForFunction(() => { const state=window.__blockcraftTest.inventoryPointerLockState(); return !state.inventoryOpen&&state.pointerLocked&&state.locked&&!state.visible; }, null, { timeout: 10000 });
    const pointerLockKeyClose = await page.evaluate(() => window.__blockcraftTest.inventoryPointerLockState());
    if (!pointerLockKeyClose.pointerLocked || pointerLockKeyClose.inventoryOpen) failures.push('Fechar o inventário com E não restaurou o Pointer Lock: ' + JSON.stringify(pointerLockKeyClose));
    console.log('Inventory real pointer-lock E close regression:', JSON.stringify(pointerLockKeyClose));
    await page.evaluate(() => window.__blockcraftTest.cleanupInventoryPointerLockTest());
    await page.waitForFunction(() => document.pointerLockElement === null, null, { timeout: 10000 });
  }

  const hitboxAudit = await page.evaluate(() => window.__blockcraftTest.auditHitboxes());
  for (const key of ['playerHeightMatchesMovement', 'playerProjectileSweep', 'mobBoxValid', 'mobProjectileSweep', 'sweepRejectsMiss', 'allMobDimensionsValid']) {
    if (!hitboxAudit[key]) failures.push('Auditoria de hitboxes falhou: ' + key + ' = ' + hitboxAudit[key]);
  }
  console.log('Hitbox regression:', JSON.stringify(hitboxAudit));
  const bedAudit = await page.evaluate(() => window.__blockcraftTest.auditBedSystem());
  if (!bedAudit.registered || !bedAudit.labeled || !bedAudit.creative || !bedAudit.recipe || !bedAudit.collision || !bedAudit.renderedAsModel) failures.push('A cama não está completa no catálogo, fabricação, colisão ou modelo 3D: ' + JSON.stringify(bedAudit));
  console.log('Bed system regression:', JSON.stringify(bedAudit));
  const housingAudit = await page.evaluate(() => window.__blockcraftTest.auditHousingValidation());
  if (!housingAudit.valid || !housingAudit.missingBedRejected || !housingAudit.door || !housingAudit.table || !housingAudit.chair || !housingAudit.light) failures.push('Validação de moradia falhou: ' + JSON.stringify(housingAudit));
  const chairAudit = await page.evaluate(() => window.__blockcraftTest.auditChairSystem());
  if (!chairAudit.registered || !chairAudit.labeled || !chairAudit.creative || !chairAudit.recipe || !chairAudit.collision || !chairAudit.renderedAsModel) failures.push('A cadeira não está completa no catálogo, fabricação, colisão ou modelo 3D: ' + JSON.stringify(chairAudit));
  console.log('Chair system regression:', JSON.stringify(chairAudit));
  console.log('Housing validation regression:', JSON.stringify(housingAudit));
  const residentAudit = await page.evaluate(() => window.__blockcraftTest.auditResidentSystem());
  if (!residentAudit.complete) failures.push('Progressão e comércio dos residentes falhou: ' + JSON.stringify(residentAudit));
  console.log('Resident system regression:', JSON.stringify(residentAudit));
  const classRewardAudit = await page.evaluate(() => window.__blockcraftTest.auditClassBossRewards());
  const sepulcherAudit = await page.evaluate(() => window.__blockcraftTest.auditSepulcherProgression());
  const riftAudit = await page.evaluate(() => window.__blockcraftTest.auditRiftMatrixProgression());
  const hardmodeAudit = await page.evaluate(() => window.__blockcraftTest.auditHardmodeContent());
  if (!hardmodeAudit.complete) failures.push('Minérios, fundição, criaturas ou equipamentos de Hardmode incompletos: ' + JSON.stringify(hardmodeAudit));
  console.log('Hardmode content regression:', JSON.stringify(hardmodeAudit));
  if (!riftAudit.complete) failures.push('Matriz da Ruptura, recompensas de classe ou gatilho de Hardmode inválidos: ' + JSON.stringify(riftAudit));
  console.log('Rift Matrix progression regression:', JSON.stringify(riftAudit));
  if (!sepulcherAudit.complete) failures.push('Câmara Sepulcral, chave, modelo cúbico ou recompensas de classe inválidos: ' + JSON.stringify(sepulcherAudit));
  console.log('Sepulcher progression regression:', JSON.stringify(sepulcherAudit));
  if (!classRewardAudit.complete) failures.push('Progressão de recompensas não cobre Guerreiro, Arqueiro e Mago em todos os chefes: ' + JSON.stringify(classRewardAudit));
  const classCatalogAudit = await page.evaluate(() => window.__blockcraftTest.auditCreativeCatalog());
  if (classCatalogAudit.missing.length || classCatalogAudit.duplicates.length || classCatalogAudit.unknown.length) failures.push('Catálogo criativo inconsistente após adicionar recompensas: ' + JSON.stringify(classCatalogAudit));
  console.log('Class reward regression:', JSON.stringify(classRewardAudit));
  console.log('Creative catalog regression:', JSON.stringify(classCatalogAudit));

  const structureAudit = await page.evaluate(() => window.__blockcraftTest.auditStructuresAndLocate());
  console.log('Structure audit details:', JSON.stringify(Object.fromEntries(Object.entries(structureAudit.results).map(([kind,audit])=>[kind,{entrance:audit.entrance,walkable:audit.walkable,collisionSamples:audit.collisionSamples,stairAccess:audit.stairAccess,openShaft:audit.openShaft}]))));
  for (const kind of ['dungeon', 'tower', 'temple']) {
    const audit = structureAudit.results[kind];
    if (!audit?.found) failures.push('Não foi encontrada estrutura do tipo ' + kind + ' para teste.');
    else {
      saveCanvas({ canvasPng: audit.screenshot }, 'test-results/structure-' + kind + '.png');
      delete audit.screenshot;
      if (audit.chestCount < 2 || audit.chestCount > 5 || !audit.allChestsAreBlocks) failures.push('Baús inválidos ou quantidade fora de 2–5 na estrutura ' + kind + ': ' + JSON.stringify(audit));
      if (!audit.multipleLootLevels) failures.push('A estrutura ' + kind + ' não distribuiu baús em níveis diferentes.');
      if (!audit.floorChecks) failures.push('Os pisos dos níveis da estrutura ' + kind + ' não estão completos.');
      if (kind === 'dungeon' && !audit.stairAccess) failures.push('A escadaria da dungeon não conecta os níveis subterrâneos.');
      if (kind === 'tower' && !audit.openShaft) failures.push('A escadaria da torre está bloqueada pelos pisos.');
      if ((kind === 'temple' || kind === 'tower') && !audit.stairAccess) failures.push('A escada ou entrada da estrutura ' + kind + ' não está acessível.');
      if (!audit.entrance) failures.push('A entrada da estrutura ' + kind + ' está bloqueada ou não foi aberta.');
      if (!audit.walkable) failures.push('A escadaria ou plataforma da estrutura ' + kind + ' possui colisão que impede a passagem.');
    }
  }
  for (const kind of ['dungeon', 'tower', 'temple']) {
    const encounters = structureAudit.encounters[kind];
    if (!encounters?.valid) failures.push('Os inimigos não foram distribuídos pelos pavimentos da estrutura ' + kind + ': ' + JSON.stringify(encounters));
  }
  if (!structureAudit.locateWorks) failures.push('O comando /locate não interpretou a expressão com distância e acento: ' + structureAudit.locateText);
  if (!structureAudit.locateGrammar) failures.push('O comando /locate apresentou plural incorreto para distância de um bloco: ' + structureAudit.locateText);
  if (!structureAudit.lootSingleUse) failures.push('O baú estrutural permitiu saque duplicado ou não concedeu recompensa uma única vez.');
  if (!structureAudit.lootPersistence) failures.push('O estado de saque do baú não foi gravado no salvamento do mundo.');
  console.log('Structures, locate and loot regression:', JSON.stringify(structureAudit));

  const waterAudit = await page.evaluate(() => window.__blockcraftTest.auditWaterGeometry());
  saveCanvas({ canvasPng: waterAudit.waterAbovePng }, 'test-results/water-above.png');
  saveCanvas({ canvasPng: waterAudit.waterBelowPng }, 'test-results/water-below.png');
  delete waterAudit.waterAbovePng;
  delete waterAudit.waterBelowPng;
  if (waterAudit.expectedWaterBlocks !== 9 || waterAudit.topFaceCount !== 7) failures.push('A superfície da água não foi gerada somente nos sete topos expostos do cenário de teste: ' + JSON.stringify(waterAudit));
  if (!waterAudit.highestSurfaceOnly) failures.push('A coluna de água está desenhando superfícies intermediárias em vez de somente a superfície mais alta.');
  if (!waterAudit.noBottomFace || !waterAudit.topVisibleFromBothSides) failures.push('A superfície da água possui face inferior ou não pode ser vista debaixo d’água.');
  if (!waterAudit.sideFacesVisibleFromBothSides) failures.push('As faces laterais da água não estão visíveis pelos dois lados.');
  if (!waterAudit.partialFlowHeights) failures.push('Os níveis parciais de água não estão gerando faixas laterais proporcionais.');
  if (!waterAudit.internalFacesSuppressed || waterAudit.invalidInternalFaces) failures.push('A água está renderizando faces internas entre blocos adjacentes.');
  if (!waterAudit.underwaterDetection) failures.push('A detecção de submersão falha em uma coluna de água com três blocos de profundidade.');
  console.log('Water geometry regression:', JSON.stringify(waterAudit));

  const waterPhysics = await page.evaluate(() => window.__blockcraftTest.auditWaterPhysics());
  if (waterPhysics.maxHorizontalFlow !== 7 || !waterPhysics.flowReachesSeven || !waterPhysics.flowStopsAtEight) failures.push('O alcance horizontal da água não corresponde a sete blocos: ' + JSON.stringify(waterPhysics));
  if (!waterPhysics.fallingWaterFullHeight) failures.push('A coluna de água em queda não mantém altura total.');
  if (!waterPhysics.sourceRegeneration) failures.push('Duas fontes com suporte sólido não regeneram uma fonte intermediária.');
  if (!waterPhysics.descendingSurfaceHeights) failures.push('Os níveis de água não produzem alturas progressivamente menores.');
  console.log('Water physics regression:', JSON.stringify(waterPhysics));

  const villages = await page.evaluate(() => window.__blockcraftTest.findVillages(48));
  const selectedVillages = [];
  for (const village of villages) {
    if (selectedVillages.every(other => Math.hypot(village.x - other.x, village.z - other.z) > 120)) {
      selectedVillages.push(village);
    }
    if (selectedVillages.length === 2) break;
  }
  if (selectedVillages.length < 2) {
    throw new Error('A geração de teste não encontrou duas vilas distintas para inspeção.');
  }

  const villagerDoorAudit = await page.evaluate(({ x, z }) => window.__blockcraftTest.auditVillagerDoor(x, z), selectedVillages[0]);
  if (!villagerDoorAudit.opened) failures.push('O aldeão não abriu a porta ao se aproximar.');
  if (!villagerDoorAudit.closedAfterPassage) failures.push('A porta não fechou depois que o aldeão passou.');
  if (!villagerDoorAudit.doorPassageCleared) failures.push('O aldeão não liberou o controle da porta após atravessá-la.');
  if (!villagerDoorAudit.removed) failures.push('A porta do teste de aldeão não foi removida corretamente.');
  console.log('Villager door regression:', JSON.stringify(villagerDoorAudit));
  const villageNavigationAudit = await page.evaluate(({ x, z }) => window.__blockcraftTest.auditVillageNavigation(x, z), selectedVillages[0]);
  if (!villageNavigationAudit.floorFound) failures.push('O aldeão não identifica o piso da casa abaixo do telhado.');
  if (!villageNavigationAudit.pathFound || !villageNavigationAudit.pathEndsAtDoor) failures.push('O aldeão não encontra uma rota válida até a porta da casa.');
  console.log('Village navigation regression:', JSON.stringify(villageNavigationAudit));
  const villageScaleAudit = await page.evaluate(({ x, z }) => window.__blockcraftTest.auditVillageScale(x, z), selectedVillages[0]);
  if (!villageScaleAudit.found || villageScaleAudit.cellSize !== 192 || villageScaleAudit.acceptancePercent !== 60 || villageScaleAudit.radius !== 78) failures.push('A escala ou a raridade das vilas não corresponde à configuração esperada.');
  if (villageScaleAudit.residentCount !== 8 || villageScaleAudit.houseSpanX !== 64 || villageScaleAudit.houseSpanZ !== 50 || villageScaleAudit.plazaHalfSize !== 8 || villageScaleAudit.farmArea !== 315 || villageScaleAudit.penArea !== 135 || villageScaleAudit.marketArea !== 81) failures.push('As estruturas ou a população da vila não foram ampliadas corretamente.');
  console.log('Village scale regression:', JSON.stringify(villageScaleAudit));

  const creativeTradeAudit = await page.evaluate(() => window.__blockcraftTest.auditCreativeVillagerTrade());
  if (!creativeTradeAudit.offerEnabled) failures.push('As ofertas de aldeão ficaram desabilitadas no criativo sem exigir pagamento.');
  if (!creativeTradeAudit.tradeCompleted) failures.push('A troca de aldeão não foi concluída no criativo.');
  if (!creativeTradeAudit.rewardGranted) failures.push('A recompensa da troca não foi concedida no criativo.');
  if (!creativeTradeAudit.paymentPreserved) failures.push('A troca no criativo consumiu os itens de pagamento.');
  console.log('Creative villager trade regression:', JSON.stringify(creativeTradeAudit));

  const farmingAudit = await page.evaluate(() => window.__blockcraftTest.auditFarming());
  if (!farmingAudit.tilled || !farmingAudit.planted || !farmingAudit.startsYoung) failures.push('A enxada não prepara o solo ou as sementes não podem ser plantadas.');
  if (!farmingAudit.hydrated || !farmingAudit.grows) failures.push('A irrigação ou o crescimento gradual do trigo não funciona.');
  if (!farmingAudit.seedAvailable || !farmingAudit.harvestDrops) failures.push('As sementes ou a progressão da plantação estão incompletas.');
  console.log('Farming regression:', JSON.stringify(farmingAudit));

  const villageSystemsAudit = await page.evaluate(() => window.__blockcraftTest.auditVillageSystems());
  if (!villageSystemsAudit.validSchedule) failures.push('A rotina diária dos aldeões não alterna corretamente entre trabalho, encontro e descanso.');
  if (!villageSystemsAudit.protectsResident) failures.push('O golem não identifica ameaças próximas aos aldeões da própria vila.');
  if (!villageSystemsAudit.villagerDetectsThreat) failures.push('O aldeão não identifica uma criatura hostil próxima.');
  if (!villageSystemsAudit.allProfessionsHaveSixTrades || !villageSystemsAudit.levels) failures.push('As seis ofertas ou a progressão dos cinco níveis de comércio estão incompletas.');
  if (!villageSystemsAudit.workstations) failures.push('As profissões não estão associadas às estações de trabalho corretas.');
  if (!villageSystemsAudit.persistence) failures.push('A posição, vida ou progressão do aldeão não foi restaurada do salvamento.');
  if (!villageSystemsAudit.childPersistence || !villageSystemsAudit.grownChildPersistence) failures.push('Filhotes e aldeões jovens não preservam crescimento após recarregar o mundo.');
  if (!villageSystemsAudit.deathPersistence) failures.push('A morte de moradores não é preservada no salvamento.');
  if (!villageSystemsAudit.residentLayout) failures.push('A população fixa da vila não corresponde às oito casas e profissões.');
  if (!villageSystemsAudit.healingWorks) failures.push('O golem não pode ser reparado corretamente com barras de ferro.');
  console.log('Village AI and golem defense regression:', JSON.stringify(villageSystemsAudit));

  const creativeCatalogAudit = await page.evaluate(() => window.__blockcraftTest.auditCreativeCatalog());
  if (creativeCatalogAudit.missing.length || creativeCatalogAudit.duplicates.length || creativeCatalogAudit.unknown.length || creativeCatalogAudit.emptyCategories.length || !creativeCatalogAudit.labels || !creativeCatalogAudit.functionalGroups || creativeCatalogAudit.categorized !== creativeCatalogAudit.totalTypes) failures.push('O inventário criativo possui itens sem categoria, duplicados, desconhecidos ou grupos funcionais incorretos.');
  console.log('Creative inventory catalog regression:', JSON.stringify(creativeCatalogAudit));

  const nonBlockItemModelsAudit = await page.evaluate(() => window.__blockcraftTest.auditNonBlockItemModels());
  if (!nonBlockItemModelsAudit.complete) failures.push(`Modelos 3D incompletos para itens não-bloco: ${nonBlockItemModelsAudit.genericFallbacks.join(', ')}`);
  console.log('Non-block item model coverage regression:', JSON.stringify(nonBlockItemModelsAudit));

  const creativeAllItemsAudit = await page.evaluate(() => window.__blockcraftTest.auditCreativeAllItems());
  if (!creativeAllItemsAudit.allVisible || !creativeAllItemsAudit.searchWorks || !creativeAllItemsAudit.allTabVisible) failures.push('O criativo não exibe ou não encontra todos os itens: ' + JSON.stringify(creativeAllItemsAudit));
  console.log('Creative all-items and search regression:', JSON.stringify(creativeAllItemsAudit));
  const itemVisualsAudit = await page.evaluate(() => window.__blockcraftTest.auditNonBlockItemVisuals());
  console.log('Non-block item visual distinctness:', JSON.stringify(itemVisualsAudit));

  const creativeNewItemsAudit = await page.evaluate(() => window.__blockcraftTest.auditCreativeNewItems());
  if (!creativeNewItemsAudit.allVisible || !creativeNewItemsAudit.allClickable || creativeNewItemsAudit.missing.length) failures.push('Os novos itens não aparecem ou não podem ser selecionados diretamente no inventário criativo.');
  console.log('Creative new items interaction regression:', JSON.stringify(creativeNewItemsAudit));

  const creativeDesertAudit = await page.evaluate(() => window.__blockcraftTest.auditCreativeDesertItems());
  if (!creativeDesertAudit.category.startsWith('Deserto') || !creativeDesertAudit.categoryVisible || !creativeDesertAudit.categoryClicked) failures.push('A categoria Deserto não está acessível por clique no inventário criativo.');
  if (!creativeDesertAudit.totemVisible || !creativeDesertAudit.powderVisible || !creativeDesertAudit.totemIcon || !creativeDesertAudit.powderIcon) failures.push('Os itens ou seus ícones não aparecem na grade visível do inventário criativo.');
  console.log('Creative desert items UI regression:', JSON.stringify(creativeDesertAudit));

  const oreBowAudit = await page.evaluate(() => window.__blockcraftTest.auditOreBows());
  if (!oreBowAudit.initialCategoryIsAll || oreBowAudit.count !== 9 || !oreBowAudit.allRecipesCraftable || !oreBowAudit.categoryVisible || !oreBowAudit.categoryClicked || !oreBowAudit.allCreativeItemsVisible || !oreBowAudit.allModelsValid || !oreBowAudit.strongerThanDiamond || !oreBowAudit.noIceBow) failures.push('Os arcos de minério não possuem receitas, modelos ou acesso correto no criativo.');
  console.log('Ore bows regression:', JSON.stringify(oreBowAudit));

  const armorSlotsAudit = await page.evaluate(() => window.__blockcraftTest.auditArmorEquipmentSlots());
  if (!armorSlotsAudit.fourSlots || !armorSlotsAudit.correctOrder || !armorSlotsAudit.dragDropTargets || !armorSlotsAudit.equippedArmorVisible || !armorSlotsAudit.accessibleNames) failures.push('Os espaços de armadura não estão completos, ordenados, acessíveis ou equipáveis por arraste.');
  console.log('Armor equipment slots regression:', JSON.stringify(armorSlotsAudit));

  const accessoryAudit = await page.evaluate(() => window.__blockcraftTest.auditAccessorySystem());
  if (!accessoryAudit.complete || !accessoryAudit.ringStacking || !accessoryAudit.invalidSlotRejected || !accessoryAudit.replacementProtected || !accessoryAudit.removalProtected) failures.push('O sistema de acessórios está sem slots, itens, receitas, modelos, efeitos ou proteção contra perda de itens.');
  console.log('Accessory system regression:', JSON.stringify(accessoryAudit));

  const magicAudit = await page.evaluate(() => window.__blockcraftTest.auditMagicExpansion());
  if (!magicAudit.mageWeaponsRegistered || !magicAudit.mageRecipes || !magicAudit.mageStats || !magicAudit.mageConsumption || !magicAudit.mageCreative || !magicAudit.mageModels || !magicAudit.mageIcons) failures.push('As armas de mago não possuem registro, receitas, dano, consumo de minério, modelos ou ícones corretos.');
  if (!magicAudit.registered || !magicAudit.recipes || !magicAudit.balancedRecipes || !magicAudit.creativeCategory || !magicAudit.swordDamage || !magicAudit.swordDurability || !magicAudit.potionHealing || !magicAudit.bombDamage || !magicAudit.bombGravity || !magicAudit.bombModelDistinct || !magicAudit.models || !magicAudit.icons) failures.push('Os novos itens mágicos não possuem registro, receitas equilibradas, modelos, ícones ou efeitos corretos.');
  console.log('Magic expansion regression:', JSON.stringify(magicAudit));

  const witchAudit = await page.evaluate(() => window.__blockcraftTest.auditWitchArmorAndGlowstone());
  if (!witchAudit.glowstoneFuel || !witchAudit.betterThanCoal || !witchAudit.magicOreSmelts || !witchAudit.glowstoneRequired || !witchAudit.otherOresStillSmelt || !witchAudit.ingotRegistered || !witchAudit.recipes || !witchAudit.creativeArmor || !witchAudit.models || !witchAudit.durability || !witchAudit.defense || !witchAudit.magicDamageBonus) failures.push('A pedra luminosa não é o melhor combustível ou a armadura de bruxo não possui receitas, modelos, defesa e bônus de dano mágico corretos.');
  console.log('Witch armor and glowstone fuel regression:', JSON.stringify(witchAudit));

  const glowstoneArmorAudit = await page.evaluate(() => window.__blockcraftTest.auditGlowstoneArmorAndQuiver());
  if (!glowstoneArmorAudit.leatherRegistered || !glowstoneArmorAudit.leatherDrop || !glowstoneArmorAudit.recipes || !glowstoneArmorAudit.creativeArmor || !glowstoneArmorAudit.models || !glowstoneArmorAudit.defense || !glowstoneArmorAudit.arrowBonuses || !glowstoneArmorAudit.quiverGate) failures.push('A armadura de pedra luminosa, a aljava ou os bônus de flechas estão incorretos.');
  console.log('Glowstone armor and quiver regression:', JSON.stringify(glowstoneArmorAudit));

  const oreBalanceAudit = await page.evaluate(() => window.__blockcraftTest.auditOreBalance());
  if (!oreBalanceAudit.registered || !oreBalanceAudit.rarityOrder || !oreBalanceAudit.depthBands || !oreBalanceAudit.resistance || !oreBalanceAudit.netheriteOnly || !oreBalanceAudit.netheriteHarderThanIce || !oreBalanceAudit.sampling) failures.push('A raridade, distribuição por profundidade ou resistência dos minérios está incorreta.');
  console.log('Ore rarity and mining resistance regression:', JSON.stringify(oreBalanceAudit));

  const netheriteAudit = await page.evaluate(() => window.__blockcraftTest.auditNetheriteProgression());
  if (!netheriteAudit.oreRegistered || !netheriteAudit.oreDrops || !netheriteAudit.oreMoreCommon || !netheriteAudit.netherOnly || !netheriteAudit.harderThanIce || !netheriteAudit.ingotRegistered || !netheriteAudit.recipes || !netheriteAudit.creativeMaterials || !netheriteAudit.creativeArmor || !netheriteAudit.models || !netheriteAudit.durability || !netheriteAudit.defense || !netheriteAudit.swordDamage || netheriteAudit.miningTier !== 5) failures.push('A progressão de netherita não possui minério, receitas, modelos, defesa ou bônus de espada corretos.');
  console.log('Netherite progression regression:', JSON.stringify(netheriteAudit));

  const specialArrowAudit = await page.evaluate(() => window.__blockcraftTest.auditSpecialArrows());
  if (!specialArrowAudit.typesRegistered || !specialArrowAudit.recipes || !specialArrowAudit.creativeVisible || !specialArrowAudit.models || !specialArrowAudit.effects) failures.push('As flechas mágicas, de cristal e de cacto não possuem registro, receitas, modelos ou efeitos distintos.');
  console.log('Special arrows regression:', JSON.stringify(specialArrowAudit));

  const caveEntranceAudit = await page.evaluate(() => window.__blockcraftTest.auditCaveSurfaceEntrances());
  if (!caveEntranceAudit.valid) failures.push('As entradas de cavernas não possuem abertura superficial, borda rochosa e câmara conectada.');
  console.log('Cave surface entrance regression:', JSON.stringify(caveEntranceAudit));

  const terrainRotationAudit = await page.evaluate(() => window.__blockcraftTest.auditTerrainBlockRotations());
  if (!terrainRotationAudit.stable) failures.push('Blocos comuns do terreno receberam rotação indevida após reconstruções repetidas de chunks.');
  console.log('Terrain block rotation regression:', JSON.stringify(terrainRotationAudit));
  const iceCrystalAudit = await page.evaluate(() => window.__blockcraftTest.auditIceCrystalGroundModel());
  if (iceCrystalAudit.visibleMeshes !== 3 || !iceCrystalAudit.blockRefs || !iceCrystalAudit.facetedGeometry) failures.push('O cristal de gelo no chão não foi renderizado como um conjunto 3D selecionável de três cristais facetados.');
  if (iceCrystalAudit.heartVisibleMeshes !== 6 || !iceCrystalAudit.heartBlockRefs || !iceCrystalAudit.heartFacetedGeometry) failures.push('O cristal de vida no chão não foi renderizado como um conjunto 3D selecionável de seis peças facetadas.');
  if (!iceCrystalAudit.solidBlockAxisAligned) failures.push('Um bloco cúbico comum herdou a rotação dos modelos de cristais no mesmo chunk.');
  console.log('Ice crystal ground model regression:', JSON.stringify(iceCrystalAudit));

  const bossEntranceAudit = await page.evaluate(() => window.__blockcraftTest.auditBossEntranceAnimations());
  if (!bossEntranceAudit.valid || !bossEntranceAudit.distinctEffects) failures.push('As animações de entrada dos bosses não iniciam, evoluem e terminam corretamente.');
  console.log('Boss entrance animation regression:', JSON.stringify(bossEntranceAudit));

  const multipleBossAudit = await page.evaluate(() => window.__blockcraftTest.auditMultipleBossSummoning());
  if (!multipleBossAudit.unlimitedByType) failures.push('A invocação de múltiplos chefes continua limitada.');
  console.log('Multiple boss audit:', JSON.stringify(multipleBossAudit));
  const bossHealthAudit = await page.evaluate(() => window.__blockcraftTest.auditBossHealthHud());
  if (!bossHealthAudit.allVisible || !bossHealthAudit.correctRatios) failures.push('As barras de vida dos três chefes não aparecem ou não refletem corretamente a vida atual.');
  if (!bossHealthAudit.optionalCorrect) failures.push('A barra de vida dos novos guardiões opcionais não aparece ou não reflete a vida atual.');
  if (bossHealthAudit.iceValue !== '800 / 1600' || bossHealthAudit.desertValue !== '950 / 1900' || bossHealthAudit.netherValue !== '1300 / 2600') failures.push('Os valores numéricos das barras de vida dos chefes estão incorretos.');
  console.log('Boss health HUD regression:', JSON.stringify(bossHealthAudit));

  const newBiomeBossAudit = await page.evaluate(() => window.__blockcraftTest.auditNewBiomesAndBosses());
  if (!newBiomeBossAudit.complete) failures.push('Os novos biomas, chefes opcionais, recompensas de classe, receitas ou itens criativos estão incompletos.');
  console.log('New biomes and guardians regression:', JSON.stringify(newBiomeBossAudit));

  const bossVisualAudit = await page.evaluate(() => window.__blockcraftTest.auditBossVisuals());
  if (!bossVisualAudit.complete || !bossVisualAudit.bosses.some(boss => boss.type === 'nether_forge' && boss.decorations?.kind === 'nether_forge')) failures.push('Os modelos visuais dos cinco chefes estão sem detalhes essenciais.');
  console.log('Boss visual regression:', JSON.stringify(bossVisualAudit));
  const bossCombatAudit = await page.evaluate(() => window.__blockcraftTest.auditBossCombatPhases());
  if (!bossCombatAudit.complete) failures.push('As fases, os avisos visuais de ataques ou a cobertura das recompensas de classe dos cinco chefes estão incompletos.');
  console.log('Boss combat phases regression:', JSON.stringify(bossCombatAudit));

  const desertBossAudit = await page.evaluate(() => window.__blockcraftTest.auditDesertBossRules());
  if (!desertBossAudit.totemRegistered || !desertBossAudit.powderRegistered) failures.push('Os itens do chefe do deserto não foram registrados.');
  if (!desertBossAudit.sandOnly) failures.push('O chefe do deserto pode ser invocado em um bloco que não seja areia.');
  if (!desertBossAudit.recipe) failures.push('A receita do Ídolo das Dunas não foi registrada corretamente.');
  if (!desertBossAudit.strongerThanIceBoss || !desertBossAudit.bossRegistered) failures.push('O Colosso das Dunas não possui registro de chefe ou não supera a vida do Titã Glacial.');
  if (desertBossAudit.dropType !== 'hard_sandstone_powder') failures.push('O drop do chefe do deserto está incorreto.');
  console.log('Desert boss regression:', JSON.stringify(desertBossAudit));

  const specializationAudit = await page.evaluate(() => window.__blockcraftTest.auditEquipmentSpecializations());
  if (!specializationAudit.complete) failures.push('As seis especializações não são determinadas corretamente pelo equipamento ou não respeitam o desbloqueio do Hardmode.');
  console.log('Equipment specialization regression:', JSON.stringify(specializationAudit));

  const manaAudit = await page.evaluate(() => window.__blockcraftTest.auditManaSystem());
  if (!manaAudit.fragmentUsed || !manaAudit.unlocked || !manaAudit.recharge || !manaAudit.manaCost || !manaAudit.blocked || !manaAudit.upgradeItemRegistered || !manaAudit.upgradeRecipe || !manaAudit.upgradeCreative || !manaAudit.upgradeModel || !manaAudit.upgradeIcon || !manaAudit.upgradeLimit || !manaAudit.fifthBlocked || !manaAudit.singleCast || manaAudit.upgrades !== 4 || manaAudit.max !== 100 || manaAudit.limit !== 100 || manaAudit.wandPower !== 200 || manaAudit.iceBookPower !== 200 || manaAudit.interval !== 3) failures.push('O desbloqueio, item de expansão, receita, limite, recarga ou consumo de mana está incorreto.');
  console.log('Mana system regression:', JSON.stringify(manaAudit));

  const netherBossAudit = await page.evaluate(() => window.__blockcraftTest.auditNetherBoss());
  if (!netherBossAudit.itemRegistered || !netherBossAudit.creativeCategory || !netherBossAudit.recipe || !netherBossAudit.netherOnly || !netherBossAudit.bossRegistered || !netherBossAudit.shieldBlocksDamage || !netherBossAudit.exposedTakesBonusDamage || !netherBossAudit.hazardVisual || !netherBossAudit.model || !netherBossAudit.drop) failures.push('A Forja Abissal está sem invocação exclusiva do Nether, receita, escudo por fases, fissuras de magma, modelo ou recompensas corretas.');
  console.log('Nether Forge boss regression:', JSON.stringify(netherBossAudit));

  const glowstoneAudit = await page.evaluate(() => window.__blockcraftTest.auditGlowstoneGeneration());
  if (!glowstoneAudit.overworldBlocked) failures.push('A geração de estruturas ainda permite pedra luminosa no mundo normal.');
  if (!glowstoneAudit.netherGlowstoneGenerated) failures.push('O Nether não gerou pedras luminosas.');
  console.log('Glowstone dimension regression:', JSON.stringify(glowstoneAudit));

  const netherAudit = await page.evaluate(() => window.__blockcraftTest.auditNether());
  if (!netherAudit.chunkLoaded || netherAudit.netherrack <= 0) failures.push('O Nether não gerou terreno de netherrack abaixo da bedrock.');
  if (netherAudit.lava <= 0) failures.push('O Nether não gerou bacias de lava subterrâneas.');
  if (!netherAudit.bedrock) failures.push('A camada inferior de bedrock do Nether não foi gerada.');
  if (!netherAudit.ceiling || !netherAudit.floor || !netherAudit.glowstone || !netherAudit.spawnPlatform || netherAudit.spawnSupports!==4) failures.push('A caverna do Nether está sem teto, piso, glowstone ou plataforma de entrada ancorada por quatro pilares.');
  if (netherAudit.staticLavaSimulationEntries !== 0) failures.push('A lava estática do Nether foi registrada desnecessariamente na simulação contínua.');
  if (!netherAudit.dynamicLavaTracked) failures.push('A lava colocada pelo jogador deixou de participar da simulação.');
  if (!netherAudit.icePickaxeCanMine || netherAudit.otherPickaxeCanMine) failures.push('A regra de mineração da bedrock não exige corretamente a picareta de gelo.');
  console.log('Nether regression:', JSON.stringify(netherAudit));
  const netherMobAudit = await page.evaluate(() => window.__blockcraftTest.auditNetherMobSpawning());
  if (!netherMobAudit.poolsSeparated) failures.push('As listas de criaturas do Nether e do mundo superior se sobrepõem.');
  if (!netherMobAudit.spawnSurfaceBelowBedrock) failures.push('Não foi encontrada uma superfície válida de netherrack para spawn abaixo da bedrock.');
  if (!netherMobAudit.mobGroundSupport) failures.push('A navegação das criaturas não reconhece o piso negativo do Nether.');
  if (!netherMobAudit.dimensionDetection) failures.push('A detecção de dimensão não separa o Nether do mundo superior.');
  console.log('Nether mob spawning regression:', JSON.stringify(netherMobAudit));

  const doorAudit = await page.evaluate(({ x, z }) => window.__blockcraftTest.auditDoor(x, z), selectedVillages[0]);
  if (!doorAudit.opened) failures.push('A porta não mudou para o estado aberto.');
  if (!doorAudit.closedCollision) failures.push('A porta fechada não bloqueou a passagem.');
  if (doorAudit.openCollision) failures.push('A porta aberta continuou bloqueando a passagem.');
  if (!doorAudit.validMeshes) failures.push('O modelo da porta não foi criado corretamente nos chunks.');
  if (!doorAudit.removed) failures.push('A remoção da porta não removeu as duas metades.');
  console.log('Door regression:', JSON.stringify(doorAudit));

  const audits = [];
  for (let i = 0; i < selectedVillages.length; i++) {
    const village = selectedVillages[i];
    const audit = await page.evaluate(({ x, z }) => window.__blockcraftTest.loadAndAudit(x, z, 2), village);
    saveCanvas(audit, `test-results/village-${i + 1}.png`);
    audits.push({ area: 'village-' + (i + 1), village: { x: village.x, z: village.z, biome: village.biome }, ...audit });
  }

  for (const [biome, radius] of [['desert', 1], ['snowy', 1], ['fungal', 1], ['salt', 1], ['cinder', 1]]) {
    const location = await page.evaluate(b => window.__blockcraftTest.findBiome(b, 1024, 32), biome);
    if (!location) throw new Error('Não foi possível localizar uma região do bioma ' + biome + ' para auditoria.');
    const audit = await page.evaluate(({ x, z, radius }) => window.__blockcraftTest.loadAndAudit(x, z, radius), { ...location, radius });
    saveCanvas(audit, `test-results/${biome}.png`);
    audits.push({ area: biome, ...audit });
  }

  const river = await page.evaluate(() => window.__blockcraftTest.findRiver(1024, 8));
  if (!river) throw new Error('Não foi possível localizar um trecho de rio para auditoria.');
  const riverAudit = await page.evaluate(({ x, z }) => window.__blockcraftTest.loadAndAudit(x, z, 1), river);
  saveCanvas(riverAudit, 'test-results/river.png');
  audits.push({ area: 'river', ...riverAudit });

  for (const audit of audits) {
    if (audit.contextLost) failures.push(audit.area + ': contexto WebGL perdido');
    if (audit.renderError) failures.push(audit.area + ': erro de renderização ' + JSON.stringify(audit.renderError));
    if (audit.invalidTransforms?.length) failures.push(audit.area + ': objetos sem matrizes ' + JSON.stringify(audit.invalidTransforms.slice(0, 10)));
    if (audit.invalidTextureStates?.length) failures.push(audit.area + ': materiais com mapa que não é textura ou textura inválida ' + JSON.stringify(audit.invalidTextureStates.slice(0, 10)));
    if (audit.materialRegistryIssues?.length) failures.push(audit.area + ': registro global de materiais inválido ' + JSON.stringify(audit.materialRegistryIssues.slice(0, 10)));
    if (!audit.drawCalls || audit.drawCalls <= 0) failures.push(audit.area + ': nenhum draw call foi enviado');
    if (!audit.chunkCount) failures.push(audit.area + ': nenhum chunk foi carregado');
    if (audit.issues.length) failures.push(audit.area + ': ' + JSON.stringify(audit.issues.slice(0, 20)));
  }
  const desertAudit = audits.find(a => a.area === 'desert');
  const snowyAudit = audits.find(a => a.area === 'snowy');
  const riverAreaAudit = audits.find(a => a.area === 'river');
  if (!(desertAudit?.totals.sand > 0)) failures.push('A região de deserto não apresentou areia renderizável.');
  if (!(snowyAudit?.totals.snow > 0)) failures.push('A região nevada não apresentou blocos de neve renderizáveis.');
  if (!(snowyAudit?.totals.snow_layer_1 > 0 && snowyAudit?.totals.snow_layer_5 > 0)) failures.push('As camadas de neve não foram completamente verificadas.');
  const fungalAudit=audits.find(a=>a.area==='fungal'),saltAudit=audits.find(a=>a.area==='salt'),cinderAudit=audits.find(a=>a.area==='cinder');
  if (!(fungalAudit?.totals.coarse_dirt>0)) failures.push('A Floresta de Esporos não apresentou terreno característico renderizável.');
  if (!(saltAudit?.totals.sand>0)) failures.push('As Planícies Salinas não apresentaram terreno arenoso renderizável.');
  if (!(cinderAudit?.totals.gravel>0)) failures.push('Os Campos de Cinza não apresentaram terreno de cascalho renderizável.');
  if (!(riverAreaAudit?.totals.water > 0)) failures.push('A região de rio não apresentou água renderizável.');
  if (!audits.some(a => (a.totals.water || 0) > 0)) failures.push('Nenhum bloco de água foi auditado.');
  if (!audits.some(a => (a.totals.gravel || 0) > 0)) failures.push('Nenhum bloco de cascalho foi auditado.');
  if (!audits.some(a => (a.totals.sand || 0) > 0)) failures.push('Nenhum bloco de areia foi auditado.');
  if (!audits.some(a => (a.totals.snow || 0) + (a.totals.snow_layer_1 || 0) + (a.totals.snow_layer_2 || 0) + (a.totals.snow_layer_3 || 0) + (a.totals.snow_layer_4 || 0) + (a.totals.snow_layer_5 || 0) > 0)) failures.push('Nenhum bloco de neve foi auditado.');

  fs.writeFileSync('test-results/render-audit.json', JSON.stringify({ audits, pageErrors }, null, 2));
  console.log(JSON.stringify({ audits: audits.map(a => ({ area: a.area, totals: a.totals, issues: a.issues.length, chunks: a.chunkCount, drawCalls: a.drawCalls, renderError: a.renderError, renderFailureObject: a.renderFailureObject, invalidTextureStates: a.invalidTextureStates?.slice(0,20), materialRegistryIssues: a.materialRegistryIssues })), pageErrors }, null, 2));

  if (pageErrors.length) failures.push('Erros no navegador: ' + pageErrors.join(' | '));
  if (failures.length) throw new Error('Falha na auditoria visual: ' + failures.join('\n'));
} finally {
  await browser.close();
}

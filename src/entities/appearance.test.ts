import { describe, expect, it } from 'vitest';
import {
  ACCESSORIES,
  BODY_SHAPES,
  FACE_STYLES,
  HAIR_COLORS,
  HAIR_STYLES,
  LOOK_FIELDS,
  LOOK_GROUPS,
  LOOK_LIMITS,
  LOOK_TABS,
  NONE_ACCESSORY,
  OUTFIT_COLORS,
  OUTFIT_STYLES,
  SKIN_TONES,
  clampLookValue,
  defaultFollowerLook,
  groupChoicesBySection,
  normalizeLookPatch,
  randomLook,
  randomLookFor,
} from './appearance';

describe('appearance: look options and presets', () => {
  it('offers male, female and neutral options with consistent limits', () => {
    expect(OUTFIT_STYLES.map((item) => item.label)).toEqual([
      '圍巾上衣',
      '吊帶褲',
      '小洋裝',
      '小斗篷',
      '帽T',
      '小制服',
      '小睡衣',
      '小恐龍裝',
      '小蜜蜂裝',
      '小丑裝',
      '小海盜裝',
      '小老虎裝',
      '山頂洞人裝',
      '小企鵝裝',
      '小木乃伊裝',
      '小寶寶裝',
      '小青蛙裝',
    ]);
    expect(HAIR_STYLES.map((item) => item.label)).toEqual([
      '瀏海短髮',
      '丸子頭',
      '雙馬尾',
      '翹翹頭',
      '刺蝟頭',
      '側分短髮',
      '光頭',
      '地中海',
      '爆炸頭',
      '雞冠頭',
      '麻花辮',
      '長直髮',
      '雙丸子',
      '飛機頭',
      '螺絲捲',
      '野人亂髮',
      '沖天炮',
      '碗公頭',
      '泡麵頭',
      '清朝辮子',
    ]);
    expect(BODY_SHAPES.map((item) => item.label)).toEqual([
      '標準',
      '圓滾滾',
      '小隻',
      '高挑',
      '大頭娃娃',
      '麻糬',
      '不倒翁',
      '瘦竹竿',
    ]);
    expect(FACE_STYLES.map((item) => item.label)).toEqual([
      '圓圓眼',
      '星星眼',
      '笑瞇眼',
      '貓貓嘴',
      '酷酷眼',
      '吐舌鬼臉',
      '鬥雞眼',
      '大暴牙',
      '嚇一跳',
      '豬鼻子',
      '血盆大口',
      '獨眼怪',
      '獅子臉',
      '豆豆眼',
      '骷髏臉',
      '香腸嘴',
      '大小眼',
      '流口水',
      '鼻涕泡',
      '熊貓眼',
      '愛心眼',
      '麻子臉',
      '怒怒臉',
      '大鼻子',
      '外星人',
    ]);
    expect(ACCESSORIES.map((item) => item.label)).toEqual([
      '葉芽',
      '小花',
      '星星',
      '莓果',
      '蝴蝶結',
      '無',
      '棒球帽',
      '護目鏡',
      '圓框眼鏡',
      '太陽眼鏡',
      '八字鬍',
      '大鬍子',
      '海盜眼罩',
      '小丑鼻',
      '皇冠',
      '牛角帽',
      '部落頭帶',
      '羽毛頭飾',
      '貓耳',
      '兔耳',
      '惡魔角',
      '海盜帽',
      '小丑帽',
      '牛仔帽',
      '光環',
      '摔角面具',
      '奶嘴',
      '派對帽',
      '獨角獸角',
      '紙箱頭',
      '平底鍋',
      '竹蜻蜓',
      'OK繃',
      '小跟班',
    ]);
    expect(LOOK_LIMITS).toEqual({
      outfit: OUTFIT_COLORS.length,
      outfitStyle: 17,
      hair: HAIR_COLORS.length,
      hairStyle: 20,
      skin: SKIN_TONES.length,
      body: 8,
      face: 25,
      accessory: 34,
    });
    expect(LOOK_GROUPS.map((group) => group.field)).toEqual([
      'outfitStyle',
      'outfit',
      'hairStyle',
      'hair',
      'body',
      'face',
      'skin',
      'accessory',
    ]);
    expect(LOOK_TABS.map((tab) => tab.id)).toEqual([
      'outfit',
      'hair',
      'face',
      'accessory',
      'body',
    ]);
    for (const tab of LOOK_TABS) {
      expect(LOOK_GROUPS.some((group) => group.tab === tab.id)).toBe(true);
    }
    const accessoryGroup = LOOK_GROUPS.find((group) => group.field === 'accessory');
    expect(accessoryGroup?.choices.at(-1)?.value).toBe(NONE_ACCESSORY);
    const faceSections = groupChoicesBySection(FACE_STYLES).map((section) => section.label);
    expect(faceSections).toEqual(['Q版表情', '搞笑怪樣']);
    const accessorySections = groupChoicesBySection(accessoryGroup?.choices ?? []).map(
      (section) => section.label,
    );
    expect(accessorySections).toEqual(['頭頂裝飾', '臉部裝飾', '趣味跟班', '無']);
  });

  it('builds deterministic default looks inside each option range', () => {
    for (let id = 1; id <= 40; id += 1) {
      const look = defaultFollowerLook(id);
      for (const field of LOOK_FIELDS) {
        expect(look[field]).toBeGreaterThanOrEqual(0);
        expect(look[field]).toBeLessThan(LOOK_LIMITS[field]);
      }
      expect(look.accessory).not.toBe(NONE_ACCESSORY);
    }
    expect(defaultFollowerLook(2).outfitStyle).toBe(2);
    expect(defaultFollowerLook(2).accessory).toBe(2);
  });

  it('clamps tampered values and normalizes partial patches', () => {
    expect(clampLookValue('outfitStyle', 99)).toBe(16);
    expect(clampLookValue('hairStyle', -3)).toBe(0);
    expect(clampLookValue('hairStyle', 99)).toBe(19);
    expect(clampLookValue('face', 4.9)).toBe(4);
    expect(clampLookValue('face', 99)).toBe(24);
    expect(clampLookValue('accessory', 99)).toBe(33);
    expect(clampLookValue('body', 99)).toBe(7);
    expect(normalizeLookPatch({ outfitStyle: 4, body: -2, face: 'cat', accessory: 6 })).toEqual({
      outfitStyle: 4,
      body: 0,
      accessory: 6,
    });
  });

  it('random looks stay in range and boy/girl presets use their pools', () => {
    const allStyles = new Set(Array.from({ length: 17 }, (_, index) => index));
    const allFaces = new Set(Array.from({ length: 25 }, (_, index) => index));
    const boyHair = new Set([0, 3, 4, 5, 6, 7, 8, 9, 13, 15, 16, 17, 18, 19]);
    const boyAccessories = new Set(
      Array.from({ length: 34 }, (_, index) => index).filter((value) => ![1, 4, 5].includes(value)),
    );
    const girlHair = new Set([0, 1, 2, 3, 8, 10, 11, 12, 14, 16, 17, 18]);
    const girlAccessories = new Set(
      Array.from({ length: 34 }, (_, index) => index).filter((value) => ![5, 10, 11].includes(value)),
    );

    for (let index = 0; index < 200; index += 1) {
      const random = randomLook();
      for (const field of LOOK_FIELDS) {
        expect(random[field]).toBeGreaterThanOrEqual(0);
        expect(random[field]).toBeLessThan(LOOK_LIMITS[field]);
      }
      const boy = randomLookFor('boy');
      expect(allStyles.has(boy.outfitStyle)).toBe(true);
      expect(boyHair.has(boy.hairStyle)).toBe(true);
      expect(allFaces.has(boy.face)).toBe(true);
      expect(boyAccessories.has(boy.accessory)).toBe(true);
      const girl = randomLookFor('girl');
      expect(allStyles.has(girl.outfitStyle)).toBe(true);
      expect(girlHair.has(girl.hairStyle)).toBe(true);
      expect(allFaces.has(girl.face)).toBe(true);
      expect(girlAccessories.has(girl.accessory)).toBe(true);
      expect(girl.accessory).not.toBe(NONE_ACCESSORY);
      for (const field of LOOK_FIELDS) {
        expect(boy[field]).toBeGreaterThanOrEqual(0);
        expect(boy[field]).toBeLessThan(LOOK_LIMITS[field]);
        expect(girl[field]).toBeGreaterThanOrEqual(0);
        expect(girl[field]).toBeLessThan(LOOK_LIMITS[field]);
      }
    }
  });

  it('includes funny faces and headwear in both boy and girl pools', () => {
    const seenBoy = { hair: new Set<number>(), face: new Set<number>(), accessory: new Set<number>() };
    const seenGirl = { hair: new Set<number>(), face: new Set<number>(), accessory: new Set<number>() };
    for (let index = 0; index < 1600; index += 1) {
      const boy = randomLookFor('boy');
      seenBoy.hair.add(boy.hairStyle);
      seenBoy.face.add(boy.face);
      seenBoy.accessory.add(boy.accessory);
      const girl = randomLookFor('girl');
      seenGirl.hair.add(girl.hairStyle);
      seenGirl.face.add(girl.face);
      seenGirl.accessory.add(girl.accessory);
    }
    for (let face = 5; face <= 24; face += 1) {
      expect(seenBoy.face.has(face)).toBe(true);
      expect(seenGirl.face.has(face)).toBe(true);
    }
    for (const accessory of [
      8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33,
    ]) {
      expect(seenBoy.accessory.has(accessory)).toBe(true);
      expect(seenGirl.accessory.has(accessory)).toBe(true);
    }
    expect(
      seenBoy.hair.has(6) &&
        seenBoy.hair.has(9) &&
        seenBoy.hair.has(13) &&
        seenBoy.hair.has(15) &&
        seenBoy.hair.has(16) &&
        seenBoy.hair.has(17) &&
        seenBoy.hair.has(18) &&
        seenBoy.hair.has(19) &&
        seenGirl.hair.has(8) &&
        seenGirl.hair.has(10) &&
        seenGirl.hair.has(11) &&
        seenGirl.hair.has(12) &&
        seenGirl.hair.has(14) &&
        seenGirl.hair.has(16) &&
        seenGirl.hair.has(17) &&
        seenGirl.hair.has(18),
    ).toBe(true);
    expect(seenBoy.accessory.has(10) && seenBoy.accessory.has(11)).toBe(true);
  });
});

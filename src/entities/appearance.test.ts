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
  NONE_ACCESSORY,
  OUTFIT_COLORS,
  OUTFIT_STYLES,
  SKIN_TONES,
  clampLookValue,
  defaultFollowerLook,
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
    ]);
    expect(BODY_SHAPES.map((item) => item.label)).toEqual([
      '標準',
      '圓滾滾',
      '小隻',
      '高挑',
      '大頭娃娃',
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
    ]);
    expect(LOOK_LIMITS).toEqual({
      outfit: OUTFIT_COLORS.length,
      outfitStyle: 13,
      hair: HAIR_COLORS.length,
      hairStyle: 16,
      skin: SKIN_TONES.length,
      body: BODY_SHAPES.length,
      face: 15,
      accessory: 26,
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
    const accessoryGroup = LOOK_GROUPS.find((group) => group.field === 'accessory');
    expect(accessoryGroup?.choices.at(-1)?.value).toBe(NONE_ACCESSORY);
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
    expect(clampLookValue('outfitStyle', 99)).toBe(12);
    expect(clampLookValue('hairStyle', -3)).toBe(0);
    expect(clampLookValue('hairStyle', 99)).toBe(15);
    expect(clampLookValue('face', 4.9)).toBe(4);
    expect(clampLookValue('face', 99)).toBe(14);
    expect(clampLookValue('accessory', 99)).toBe(25);
    expect(clampLookValue('body', 99)).toBe(4);
    expect(normalizeLookPatch({ outfitStyle: 4, body: -2, face: 'cat', accessory: 6 })).toEqual({
      outfitStyle: 4,
      body: 0,
      accessory: 6,
    });
  });

  it('random looks stay in range and boy/girl presets use their pools', () => {
    const boyStyles = new Set([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const boyHair = new Set([0, 3, 4, 5, 6, 7, 8, 9, 13, 15]);
    const boyFaces = new Set([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    const boyAccessories = new Set([
      0, 2, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
    ]);
    const girlStyles = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const girlHair = new Set([0, 1, 2, 3, 8, 10, 11, 12, 14]);
    const girlFaces = new Set([0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    const girlAccessories = new Set([
      0, 1, 2, 3, 4, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
    ]);

    for (let index = 0; index < 200; index += 1) {
      const random = randomLook();
      for (const field of LOOK_FIELDS) {
        expect(random[field]).toBeGreaterThanOrEqual(0);
        expect(random[field]).toBeLessThan(LOOK_LIMITS[field]);
      }
      const boy = randomLookFor('boy');
      expect(boyStyles.has(boy.outfitStyle)).toBe(true);
      expect(boyHair.has(boy.hairStyle)).toBe(true);
      expect(boyFaces.has(boy.face)).toBe(true);
      expect(boyAccessories.has(boy.accessory)).toBe(true);
      const girl = randomLookFor('girl');
      expect(girlStyles.has(girl.outfitStyle)).toBe(true);
      expect(girlHair.has(girl.hairStyle)).toBe(true);
      expect(girlFaces.has(girl.face)).toBe(true);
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
    for (let index = 0; index < 1200; index += 1) {
      const boy = randomLookFor('boy');
      seenBoy.hair.add(boy.hairStyle);
      seenBoy.face.add(boy.face);
      seenBoy.accessory.add(boy.accessory);
      const girl = randomLookFor('girl');
      seenGirl.hair.add(girl.hairStyle);
      seenGirl.face.add(girl.face);
      seenGirl.accessory.add(girl.accessory);
    }
    for (const face of [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]) {
      expect(seenBoy.face.has(face)).toBe(true);
      expect(seenGirl.face.has(face)).toBe(true);
    }
    for (const accessory of [8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]) {
      expect(seenBoy.accessory.has(accessory)).toBe(true);
      expect(seenGirl.accessory.has(accessory)).toBe(true);
    }
    expect(
      seenBoy.hair.has(6) &&
        seenBoy.hair.has(9) &&
        seenBoy.hair.has(13) &&
        seenBoy.hair.has(15) &&
        seenGirl.hair.has(8) &&
        seenGirl.hair.has(10) &&
        seenGirl.hair.has(11) &&
        seenGirl.hair.has(12) &&
        seenGirl.hair.has(14),
    ).toBe(true);
    expect(seenBoy.accessory.has(10) && seenBoy.accessory.has(11)).toBe(true);
  });
});

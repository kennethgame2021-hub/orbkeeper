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
    ]);
    expect(HAIR_STYLES.map((item) => item.label)).toEqual([
      '瀏海短髮',
      '丸子頭',
      '雙馬尾',
      '翹翹頭',
      '刺蝟頭',
      '側分短髮',
    ]);
    expect(FACE_STYLES.map((item) => item.label)).toEqual([
      '圓圓眼',
      '星星眼',
      '笑瞇眼',
      '貓貓嘴',
      '酷酷眼',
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
    ]);
    expect(LOOK_LIMITS).toEqual({
      outfit: OUTFIT_COLORS.length,
      outfitStyle: 6,
      hair: HAIR_COLORS.length,
      hairStyle: 6,
      skin: SKIN_TONES.length,
      body: BODY_SHAPES.length,
      face: 5,
      accessory: 8,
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
    expect(clampLookValue('outfitStyle', 99)).toBe(5);
    expect(clampLookValue('hairStyle', -3)).toBe(0);
    expect(clampLookValue('face', 4.9)).toBe(4);
    expect(clampLookValue('accessory', 99)).toBe(7);
    expect(normalizeLookPatch({ outfitStyle: 4, body: -2, face: 'cat', accessory: 6 })).toEqual({
      outfitStyle: 4,
      body: 0,
      accessory: 6,
    });
  });

  it('random looks stay in range and boy/girl presets use their pools', () => {
    const boyStyles = new Set([0, 1, 3, 4, 5]);
    const boyHair = new Set([0, 3, 4, 5]);
    const boyFaces = new Set([0, 1, 3, 4]);
    const boyAccessories = new Set([0, 2, 3, 6, 7]);
    const girlHair = new Set([0, 1, 2, 3]);
    const girlFaces = new Set([0, 1, 2, 3]);
    const girlAccessories = new Set([0, 1, 2, 3, 4]);

    for (let index = 0; index < 60; index += 1) {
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
});

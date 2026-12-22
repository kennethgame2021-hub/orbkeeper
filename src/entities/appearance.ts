import { clamp } from '../core/math';

export interface FollowerLook {
  outfit: number;
  outfitStyle: number;
  hair: number;
  hairStyle: number;
  skin: number;
  body: number;
  face: number;
  accessory: number;
}

export type FollowerLookField = keyof FollowerLook;
export type FollowerLookPatch = Partial<FollowerLook>;

export interface LookChoice {
  value: number;
  label: string;
  color?: string;
}

export interface LookGroup {
  field: FollowerLookField;
  label: string;
  kind: 'color' | 'text';
  choices: LookChoice[];
}

export const OUTFIT_COLORS: string[] = [
  '#e8785a',
  '#2f9d94',
  '#7a6bd6',
  '#e3a53a',
  '#d95f8a',
  '#4f8fd9',
  '#7bb05a',
  '#c96a3a',
];

export const OUTFIT_COLOR_LABELS = [
  '珊瑚橘',
  '湖水青',
  '紫羅蘭',
  '蜂蜜黃',
  '莓果粉',
  '天空藍',
  '嫩芽綠',
  '焦糖橘',
];

export const OUTFIT_STYLES: LookChoice[] = [
  { value: 0, label: '圍巾上衣' },
  { value: 1, label: '吊帶褲' },
  { value: 2, label: '小洋裝' },
  { value: 3, label: '小斗篷' },
  { value: 4, label: '帽T' },
  { value: 5, label: '小制服' },
  { value: 6, label: '小睡衣' },
  { value: 7, label: '小恐龍裝' },
  { value: 8, label: '小蜜蜂裝' },
  { value: 9, label: '小丑裝' },
  { value: 10, label: '小海盜裝' },
  { value: 11, label: '小老虎裝' },
  { value: 12, label: '山頂洞人裝' },
];

export const HAIR_COLORS: string[] = [
  '#6d4a3a',
  '#3f3a4a',
  '#c97a4a',
  '#f0c45c',
  '#f29bb5',
  '#9b8cf2',
  '#6fb7e8',
  '#7fc98a',
  '#e8e2d8',
  '#a86a4a',
];

export const HAIR_COLOR_LABELS = [
  '栗棕',
  '墨黑',
  '焦糖橘',
  '蜂蜜金',
  '草莓粉',
  '薰衣草',
  '天空藍',
  '薄荷綠',
  '銀白',
  '紅棕',
];

export const HAIR_STYLES: LookChoice[] = [
  { value: 0, label: '瀏海短髮' },
  { value: 1, label: '丸子頭' },
  { value: 2, label: '雙馬尾' },
  { value: 3, label: '翹翹頭' },
  { value: 4, label: '刺蝟頭' },
  { value: 5, label: '側分短髮' },
  { value: 6, label: '光頭' },
  { value: 7, label: '地中海' },
  { value: 8, label: '爆炸頭' },
  { value: 9, label: '雞冠頭' },
  { value: 10, label: '麻花辮' },
  { value: 11, label: '長直髮' },
  { value: 12, label: '雙丸子' },
  { value: 13, label: '飛機頭' },
  { value: 14, label: '螺絲捲' },
  { value: 15, label: '野人亂髮' },
];

export const SKIN_TONES: string[] = [
  '#ffe0c2',
  '#f7c9a3',
  '#e8b48c',
  '#d69b78',
  '#b98562',
  '#8f6248',
];

export const SKIN_LABELS = ['白皙', '蜜桃', '小麥', '暖棕', '焦糖', '深棕'];

export const BODY_SHAPES: LookChoice[] = [
  { value: 0, label: '標準' },
  { value: 1, label: '圓滾滾' },
  { value: 2, label: '小隻' },
  { value: 3, label: '高挑' },
  { value: 4, label: '大頭娃娃' },
];

export const FACE_STYLES: LookChoice[] = [
  { value: 0, label: '圓圓眼' },
  { value: 1, label: '星星眼' },
  { value: 2, label: '笑瞇眼' },
  { value: 3, label: '貓貓嘴' },
  { value: 4, label: '酷酷眼' },
  { value: 5, label: '吐舌鬼臉' },
  { value: 6, label: '鬥雞眼' },
  { value: 7, label: '大暴牙' },
  { value: 8, label: '嚇一跳' },
  { value: 9, label: '豬鼻子' },
  { value: 10, label: '血盆大口' },
  { value: 11, label: '獨眼怪' },
  { value: 12, label: '獅子臉' },
  { value: 13, label: '豆豆眼' },
  { value: 14, label: '骷髏臉' },
];

export const NONE_ACCESSORY = 5;

export const ACCESSORIES: LookChoice[] = [
  { value: 0, label: '葉芽' },
  { value: 1, label: '小花' },
  { value: 2, label: '星星' },
  { value: 3, label: '莓果' },
  { value: 4, label: '蝴蝶結' },
  { value: 5, label: '無' },
  { value: 6, label: '棒球帽' },
  { value: 7, label: '護目鏡' },
  { value: 8, label: '圓框眼鏡' },
  { value: 9, label: '太陽眼鏡' },
  { value: 10, label: '八字鬍' },
  { value: 11, label: '大鬍子' },
  { value: 12, label: '海盜眼罩' },
  { value: 13, label: '小丑鼻' },
  { value: 14, label: '皇冠' },
  { value: 15, label: '牛角帽' },
  { value: 16, label: '部落頭帶' },
  { value: 17, label: '羽毛頭飾' },
  { value: 18, label: '貓耳' },
  { value: 19, label: '兔耳' },
  { value: 20, label: '惡魔角' },
  { value: 21, label: '海盜帽' },
  { value: 22, label: '小丑帽' },
  { value: 23, label: '牛仔帽' },
  { value: 24, label: '光環' },
  { value: 25, label: '摔角面具' },
];

export type LookPreset = 'boy' | 'girl';

export const SCARF_COLORS: string[] = [
  '#ffd66b',
  '#f7a8c4',
  '#8fe3d6',
  '#ffb38a',
  '#c9b8ff',
  '#9ed8ff',
  '#c7ec8a',
  '#ffcf9e',
];

export const EYE_COLORS: string[] = [
  '#2f6f6a',
  '#6b4a2e',
  '#4a4f8a',
  '#7a4a2e',
  '#2f6f6a',
  '#3a5f8a',
  '#4d6b2f',
  '#7a4a2e',
];

export const LEAF_COLORS: string[] = ['#6fbf66', '#5fae5d', '#8ccf6e', '#58a85a'];

export const LOOK_FIELDS: FollowerLookField[] = [
  'outfit',
  'outfitStyle',
  'hair',
  'hairStyle',
  'skin',
  'body',
  'face',
  'accessory',
];

export const LOOK_LIMITS: Record<FollowerLookField, number> = {
  outfit: OUTFIT_COLORS.length,
  outfitStyle: OUTFIT_STYLES.length,
  hair: HAIR_COLORS.length,
  hairStyle: HAIR_STYLES.length,
  skin: SKIN_TONES.length,
  body: BODY_SHAPES.length,
  face: FACE_STYLES.length,
  accessory: ACCESSORIES.length,
};

export const LOOK_GROUPS: LookGroup[] = [
  { field: 'outfitStyle', label: '造型', kind: 'text', choices: OUTFIT_STYLES },
  {
    field: 'outfit',
    label: '服裝顏色',
    kind: 'color',
    choices: OUTFIT_COLORS.map((color, index) => ({
      value: index,
      label: OUTFIT_COLOR_LABELS[index] ?? `顏色 ${index + 1}`,
      color,
    })),
  },
  { field: 'hairStyle', label: '髮型', kind: 'text', choices: HAIR_STYLES },
  {
    field: 'hair',
    label: '髮色',
    kind: 'color',
    choices: HAIR_COLORS.map((color, index) => ({
      value: index,
      label: HAIR_COLOR_LABELS[index] ?? `髮色 ${index + 1}`,
      color,
    })),
  },
  { field: 'body', label: '身形', kind: 'text', choices: BODY_SHAPES },
  { field: 'face', label: '樣貌', kind: 'text', choices: FACE_STYLES },
  {
    field: 'skin',
    label: '膚色',
    kind: 'color',
    choices: SKIN_TONES.map((color, index) => ({
      value: index,
      label: SKIN_LABELS[index] ?? `膚色 ${index + 1}`,
      color,
    })),
  },
  {
    field: 'accessory',
    label: '配件',
    kind: 'text',
    choices: [
      ...ACCESSORIES.filter((item) => item.value !== NONE_ACCESSORY),
      ...ACCESSORIES.filter((item) => item.value === NONE_ACCESSORY),
    ],
  },
];

export function isLookField(value: string | undefined): value is FollowerLookField {
  return value !== undefined && (LOOK_FIELDS as string[]).includes(value);
}

export function clampLookValue(field: FollowerLookField, value: number): number {
  return clamp(Math.trunc(value), 0, LOOK_LIMITS[field] - 1);
}

export function defaultFollowerLook(id: number): FollowerLook {
  const accessoryPool = ACCESSORIES.filter((item) => item.value !== NONE_ACCESSORY);
  return {
    outfit: id % OUTFIT_COLORS.length,
    outfitStyle: id % OUTFIT_STYLES.length,
    hair: (id * 3 + 1) % HAIR_COLORS.length,
    hairStyle: id % HAIR_STYLES.length,
    skin: (id * 5) % SKIN_TONES.length,
    body: id % BODY_SHAPES.length,
    face: id % FACE_STYLES.length,
    accessory: accessoryPool[id % accessoryPool.length]?.value ?? 0,
  };
}

export function getFollowerLook(look: FollowerLook): FollowerLook {
  return {
    outfit: look.outfit,
    outfitStyle: look.outfitStyle,
    hair: look.hair,
    hairStyle: look.hairStyle,
    skin: look.skin,
    body: look.body,
    face: look.face,
    accessory: look.accessory,
  };
}

export function normalizeLookPatch(patch: Record<string, unknown>): FollowerLookPatch {
  const result: FollowerLookPatch = {};
  for (const field of LOOK_FIELDS) {
    const value = patch[field];
    if (typeof value === 'number' && Number.isFinite(value)) {
      result[field] = clampLookValue(field, value);
    }
  }
  return result;
}

export function randomLook(): FollowerLook {
  const pick = (field: FollowerLookField): number => Math.floor(Math.random() * LOOK_LIMITS[field]);
  return {
    outfit: pick('outfit'),
    outfitStyle: pick('outfitStyle'),
    hair: pick('hair'),
    hairStyle: pick('hairStyle'),
    skin: pick('skin'),
    body: pick('body'),
    face: pick('face'),
    accessory: pick('accessory'),
  };
}

export function randomLookFor(preset: LookPreset): FollowerLook {
  const base = randomLook();
  const pick = (values: number[]): number =>
    values[Math.floor(Math.random() * values.length)] ?? values[0] ?? 0;
  if (preset === 'boy') {
    return {
      ...base,
      outfitStyle: pick([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
      hairStyle: pick([0, 3, 4, 5, 6, 7, 8, 9, 13, 15]),
      face: pick([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]),
      accessory: pick([
        0, 2, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
      ]),
    };
  }
  return {
    ...base,
    outfitStyle: pick([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
    hairStyle: pick([0, 1, 2, 3, 8, 10, 11, 12, 14]),
    face: pick([0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]),
    accessory: pick([
      0, 1, 2, 3, 4, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
    ]),
  };
}

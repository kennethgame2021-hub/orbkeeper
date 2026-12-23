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
  section?: string;
}

export type LookTab = 'outfit' | 'hair' | 'face' | 'accessory' | 'body';

export interface LookTabDef {
  id: LookTab;
  label: string;
}

export const LOOK_TABS: LookTabDef[] = [
  { id: 'outfit', label: '造型' },
  { id: 'hair', label: '髮型' },
  { id: 'face', label: '樣貌' },
  { id: 'accessory', label: '配件' },
  { id: 'body', label: '身形' },
];

export interface LookGroup {
  field: FollowerLookField;
  label: string;
  kind: 'color' | 'text';
  tab: LookTab;
  choices: LookChoice[];
}

export interface LookSection {
  label: string;
  choices: LookChoice[];
}

export function groupChoicesBySection(choices: LookChoice[]): LookSection[] {
  const sections: LookSection[] = [];
  for (const choice of choices) {
    const label = choice.section ?? '';
    const existing = sections.find((section) => section.label === label);
    if (existing) {
      existing.choices.push(choice);
    } else {
      sections.push({ label, choices: [choice] });
    }
  }
  return sections;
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
  { value: 13, label: '小企鵝裝' },
  { value: 14, label: '小木乃伊裝' },
  { value: 15, label: '小寶寶裝' },
  { value: 16, label: '小青蛙裝' },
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
  { value: 16, label: '沖天炮' },
  { value: 17, label: '碗公頭' },
  { value: 18, label: '泡麵頭' },
  { value: 19, label: '清朝辮子' },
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
  { value: 5, label: '麻糬' },
  { value: 6, label: '不倒翁' },
  { value: 7, label: '瘦竹竿' },
];

export const FACE_STYLES: LookChoice[] = [
  { value: 0, label: '圓圓眼', section: 'Q版表情' },
  { value: 1, label: '星星眼', section: 'Q版表情' },
  { value: 2, label: '笑瞇眼', section: 'Q版表情' },
  { value: 3, label: '貓貓嘴', section: 'Q版表情' },
  { value: 4, label: '酷酷眼', section: 'Q版表情' },
  { value: 5, label: '吐舌鬼臉', section: '搞笑怪樣' },
  { value: 6, label: '鬥雞眼', section: '搞笑怪樣' },
  { value: 7, label: '大暴牙', section: '搞笑怪樣' },
  { value: 8, label: '嚇一跳', section: '搞笑怪樣' },
  { value: 9, label: '豬鼻子', section: '搞笑怪樣' },
  { value: 10, label: '血盆大口', section: '搞笑怪樣' },
  { value: 11, label: '獨眼怪', section: '搞笑怪樣' },
  { value: 12, label: '獅子臉', section: '搞笑怪樣' },
  { value: 13, label: '豆豆眼', section: 'Q版表情' },
  { value: 14, label: '骷髏臉', section: '搞笑怪樣' },
  { value: 15, label: '香腸嘴', section: '搞笑怪樣' },
  { value: 16, label: '大小眼', section: '搞笑怪樣' },
  { value: 17, label: '流口水', section: 'Q版表情' },
  { value: 18, label: '鼻涕泡', section: 'Q版表情' },
  { value: 19, label: '熊貓眼', section: '搞笑怪樣' },
  { value: 20, label: '愛心眼', section: 'Q版表情' },
  { value: 21, label: '麻子臉', section: '搞笑怪樣' },
  { value: 22, label: '怒怒臉', section: 'Q版表情' },
  { value: 23, label: '大鼻子', section: '搞笑怪樣' },
  { value: 24, label: '外星人', section: '搞笑怪樣' },
];

export const NONE_ACCESSORY = 5;

export const ACCESSORIES: LookChoice[] = [
  { value: 0, label: '葉芽', section: '頭頂裝飾' },
  { value: 1, label: '小花', section: '頭頂裝飾' },
  { value: 2, label: '星星', section: '頭頂裝飾' },
  { value: 3, label: '莓果', section: '頭頂裝飾' },
  { value: 4, label: '蝴蝶結', section: '頭頂裝飾' },
  { value: 5, label: '無', section: '無' },
  { value: 6, label: '棒球帽', section: '頭頂裝飾' },
  { value: 7, label: '護目鏡', section: '臉部裝飾' },
  { value: 8, label: '圓框眼鏡', section: '臉部裝飾' },
  { value: 9, label: '太陽眼鏡', section: '臉部裝飾' },
  { value: 10, label: '八字鬍', section: '臉部裝飾' },
  { value: 11, label: '大鬍子', section: '臉部裝飾' },
  { value: 12, label: '海盜眼罩', section: '臉部裝飾' },
  { value: 13, label: '小丑鼻', section: '臉部裝飾' },
  { value: 14, label: '皇冠', section: '頭頂裝飾' },
  { value: 15, label: '牛角帽', section: '頭頂裝飾' },
  { value: 16, label: '部落頭帶', section: '頭頂裝飾' },
  { value: 17, label: '羽毛頭飾', section: '頭頂裝飾' },
  { value: 18, label: '貓耳', section: '頭頂裝飾' },
  { value: 19, label: '兔耳', section: '頭頂裝飾' },
  { value: 20, label: '惡魔角', section: '頭頂裝飾' },
  { value: 21, label: '海盜帽', section: '頭頂裝飾' },
  { value: 22, label: '小丑帽', section: '頭頂裝飾' },
  { value: 23, label: '牛仔帽', section: '頭頂裝飾' },
  { value: 24, label: '光環', section: '頭頂裝飾' },
  { value: 25, label: '摔角面具', section: '臉部裝飾' },
  { value: 26, label: '奶嘴', section: '臉部裝飾' },
  { value: 27, label: '派對帽', section: '頭頂裝飾' },
  { value: 28, label: '獨角獸角', section: '頭頂裝飾' },
  { value: 29, label: '紙箱頭', section: '頭頂裝飾' },
  { value: 30, label: '平底鍋', section: '頭頂裝飾' },
  { value: 31, label: '竹蜻蜓', section: '頭頂裝飾' },
  { value: 32, label: 'OK繃', section: '臉部裝飾' },
  { value: 33, label: '小跟班', section: '趣味跟班' },
];

const ACCESSORY_SECTION_ORDER = ['頭頂裝飾', '臉部裝飾', '趣味跟班', '無'];

function sortAccessoriesBySection(): LookChoice[] {
  const sorted: LookChoice[] = [];
  for (const section of ACCESSORY_SECTION_ORDER) {
    sorted.push(...ACCESSORIES.filter((item) => item.section === section));
  }
  return sorted;
}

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
  { field: 'outfitStyle', label: '造型', kind: 'text', tab: 'outfit', choices: OUTFIT_STYLES },
  {
    field: 'outfit',
    label: '服裝顏色',
    kind: 'color',
    tab: 'outfit',
    choices: OUTFIT_COLORS.map((color, index) => ({
      value: index,
      label: OUTFIT_COLOR_LABELS[index] ?? `顏色 ${index + 1}`,
      color,
    })),
  },
  { field: 'hairStyle', label: '髮型', kind: 'text', tab: 'hair', choices: HAIR_STYLES },
  {
    field: 'hair',
    label: '髮色',
    kind: 'color',
    tab: 'hair',
    choices: HAIR_COLORS.map((color, index) => ({
      value: index,
      label: HAIR_COLOR_LABELS[index] ?? `髮色 ${index + 1}`,
      color,
    })),
  },
  { field: 'body', label: '身形', kind: 'text', tab: 'body', choices: BODY_SHAPES },
  { field: 'face', label: '樣貌', kind: 'text', tab: 'face', choices: FACE_STYLES },
  {
    field: 'skin',
    label: '膚色',
    kind: 'color',
    tab: 'body',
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
    tab: 'accessory',
    choices: sortAccessoriesBySection(),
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

const ALL_OUTFIT_STYLES = OUTFIT_STYLES.map((item) => item.value);
const ALL_FACES = FACE_STYLES.map((item) => item.value);

export function randomLookFor(preset: LookPreset): FollowerLook {
  const base = randomLook();
  const pick = (values: number[]): number =>
    values[Math.floor(Math.random() * values.length)] ?? values[0] ?? 0;
  if (preset === 'boy') {
    return {
      ...base,
      outfitStyle: pick(ALL_OUTFIT_STYLES),
      hairStyle: pick([0, 3, 4, 5, 6, 7, 8, 9, 13, 15, 16, 17, 18, 19]),
      face: pick(ALL_FACES),
      accessory: pick(
        ACCESSORIES.filter((item) => item.value !== NONE_ACCESSORY && ![1, 4].includes(item.value)).map(
          (item) => item.value,
        ),
      ),
    };
  }
  return {
    ...base,
    outfitStyle: pick(ALL_OUTFIT_STYLES),
    hairStyle: pick([0, 1, 2, 3, 8, 10, 11, 12, 14, 16, 17, 18]),
    face: pick(ALL_FACES),
    accessory: pick(
      ACCESSORIES.filter((item) => item.value !== NONE_ACCESSORY && ![10, 11].includes(item.value)).map(
        (item) => item.value,
      ),
    ),
  };
}

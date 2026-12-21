export type PowerType = 'rain' | 'sunlight' | 'lightning' | 'bless';

export interface PowerDef {
  type: PowerType;
  name: string;
  description: string;
  cost: number;
  radiusTiles: number;
  duration: number;
  gesture: 'area' | 'point';
  color: string;
}

export const POWER_DEFS: Record<PowerType, PowerDef> = {
  rain: {
    type: 'rain',
    name: '降雨',
    description: '在指定區域降下甘霖：滋潤土地、催生植物、澆熄火災，並為農田與果園補充能量。',
    cost: 12,
    radiusTiles: 2.4,
    duration: 4.5,
    gesture: 'area',
    color: '#3f95db',
  },
  sunlight: {
    type: 'sunlight',
    name: '日照',
    description: '灑下溫暖日光：加速植物與作物生長、為農田補充能量，並在持續期間微幅回復魔力。',
    cost: 10,
    radiusTiles: 2.4,
    duration: 4.5,
    gesture: 'area',
    color: '#f0a62e',
  },
  lightning: {
    type: 'lightning',
    name: '閃電',
    description: '召來單點落雷：淨化遠古岩層、可能點燃植被，並驚嚇附近信徒；瞭望塔可安撫信徒。',
    cost: 18,
    radiusTiles: 2.2,
    duration: 1.15,
    gesture: 'point',
    color: '#e8b62a',
  },
  bless: {
    type: 'bless',
    name: '祝福',
    description: '引導信徒聚集歡呼，提升範圍內的工作速度與收成，持續 10 秒。',
    cost: 8,
    radiusTiles: 2.8,
    duration: 4.0,
    gesture: 'area',
    color: '#ee7c61',
  },
};

export const POWER_TYPES: PowerType[] = ['rain', 'sunlight', 'lightning', 'bless'];

export interface ActiveEffect {
  id: number;
  type: PowerType;
  centerAngle: number;
  radiusTiles: number;
  elapsed: number;
  duration: number;
  notified: Set<number>;
  fulfilled: Set<number>;
  seed: number;
  emitTimer: number;
}

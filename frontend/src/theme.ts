import { theme } from 'antd';
import type { ThemeConfig } from 'antd';

const { defaultAlgorithm } = theme;

const themeConfig: ThemeConfig = {
  algorithm: defaultAlgorithm,
  token: {
    colorPrimary: '#165DFF',
    colorInfo: '#165DFF',
    colorSuccess: '#00b42a',
    colorWarning: '#ff7d00',
    colorError: '#f53f3f',
    colorTextBase: '#334155',
    colorBgBase: '#FFFFFF',
    fontSize: 14,
    fontFamily:
      "'Instrument Sans', 'DM Sans', 'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif",
    borderRadius: 6,
    borderRadiusSM: 4,
    borderRadiusLG: 12,
    sizeStep: 4,
    sizeUnit: 4,
    wireframe: false,
  },
  components: {
    Button: {
      controlHeight: 32,
      borderRadius: 6,
    },
    Table: {
      headerBg: '#F5F7FA',
      headerColor: '#1D2129',
      rowHoverBg: '#EBF2FF',
    },
  },
};

export const SEMANTIC_COLORS = {
  primary: '#165DFF',
  success: '#00b42a',
  warning: '#ff7d00',
  error: '#f53f3f',
} as const;

export default themeConfig;

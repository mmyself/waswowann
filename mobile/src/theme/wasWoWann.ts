import { Platform } from "react-native";

export const Colors = {
  paper: "#FAFAFA",
  surface: "#FFFFFF",
  surfaceSubtle: "#F4F4F5",
  ink: "#111111",
  muted: "#71717A",
  control: "#A1A1AA",
  line: "#E4E4E7",
  lineStrong: "#D4D4D8",
  inverse: "#FFFFFF",

  rust: "#D9482B",
  rustHover: "#B83A20",
  rustSoft: "#FDF1EE",
  rustBorder: "#E8B9AC",

  onTrackText: "#15803D",
  onTrackBg: "#F0FDF4",
  onTrackBorder: "#86EFAC",

  atRiskText: "#A16207",
  atRiskBg: "#FEFCE8",
  atRiskBorder: "#FDE047",

  brokenText: "#B91C1C",
  brokenBg: "#FEF2F2",
  brokenBorder: "#FCA5A5",

  cancelledText: "#71717A",
  cancelledBg: "#F4F4F5",
  cancelledBorder: "#D4D4D8",

  predictedText: "#1D4ED8",
  predictedBg: "#EFF6FF",
  predictedBorder: "#93C5FD",

  aiPriorText: "#6D28D9",
  aiPriorBg: "#F5F3FF",
  aiPriorBorder: "#C4B5FD",

  warningText: "#795200",
  warningBg: "#FFF5D6",
  warningBorder: "#D97706",
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const Radius = {
  sm: 4,
  md: 8,
  lg: 12,
  pill: 999,
} as const;

export const Fonts = {
  serif: Platform.select({
    ios: "Georgia",
    android: "serif",
    default: "Georgia, 'Times New Roman', serif",
  }),
  sans: Platform.select({
    ios: "Avenir Next",
    android: "sans-serif",
    default: "System",
  }),
  mono: Platform.select({
    ios: "Menlo",
    android: "monospace",
    default: "monospace",
  }),
} as const;

export const CardShadow = Platform.select({
  ios: {
    shadowColor: "#111111",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
  },
  android: {
    elevation: 2,
  },
  default: {},
}) as Record<string, unknown>;

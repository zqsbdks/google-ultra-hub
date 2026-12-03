import {
  Award,
  BookOpen,
  Box,
  Calendar,
  Clapperboard,
  Cloud,
  Code2,
  Cpu,
  Database,
  FileText,
  Flame,
  FlaskConical,
  Gift,
  GitPullRequest,
  Globe,
  HardDrive,
  HeartPulse,
  Home,
  Image,
  KeyRound,
  Languages,
  Mail,
  MapPin,
  Music,
  PlaySquare,
  Presentation,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  StickyNote,
  Table,
  Terminal,
  UserPlus,
  Users,
  Video,
  type LucideIcon
} from 'lucide-react';
import type { ToolCategory } from '../shared/types';

export const ICON_MAP: Record<string, LucideIcon> = {
  Sparkles,
  BookOpen,
  Search,
  Languages,
  Cpu,
  Code2,
  KeyRound,
  GitPullRequest,
  Terminal,
  Cloud,
  Flame,
  Award,
  Smartphone,
  Clapperboard,
  Box,
  FlaskConical,
  Image,
  HardDrive,
  Mail,
  FileText,
  Table,
  Presentation,
  Video,
  Users,
  Calendar,
  StickyNote,
  PlaySquare,
  Music,
  Home,
  HeartPulse,
  MapPin,
  Gift,
  Database,
  UserPlus,
  ShieldCheck,
  Globe
};

export function getToolIcon(name: string): LucideIcon {
  return ICON_MAP[name] || Globe;
}

export const CATEGORY_META: Record<
  ToolCategory,
  { label: string; shortLabel: string; description: string }
> = {
  ai: {
    label: '日常 AI 与研究',
    shortLabel: '日常 AI',
    description: 'Gemini 旗舰对话、私人知识库 Notebook、AI 搜索与翻译'
  },
  dev: {
    label: '编程、API 与算力',
    shortLabel: '开发算力',
    description: 'Antigravity、AI Studio 额度、Jules、Colab GPU 与开发者计划'
  },
  creative: {
    label: '影视、图像与 3D',
    shortLabel: '影视创作',
    description: 'Google Flow（Veo 视频/音乐）、Whisk、Project Genie 3D 世界'
  },
  workspace: {
    label: '办公套件 (Workspace)',
    shortLabel: '办公套件',
    description: 'Drive 云盘、Gmail、文档/表格/PPT、Vids 与 Meet 会议'
  },
  lifestyle: {
    label: '影音娱乐与智能生活',
    shortLabel: '影音生活',
    description: 'YouTube 家庭版、Music、Home 智能家居与 Health 健康'
  },
  membership: {
    label: '会员权益与家庭组',
    shortLabel: '会员家庭',
    description: 'Google One 福利总台、20TB/30TB 存储与家庭组 6 人共享管理'
  }
};

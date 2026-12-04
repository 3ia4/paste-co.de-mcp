export interface ProjectSummary {
  id: string;
  url: string;
  title: string;
  description?: string;
  game?: string;
  category?: string;
  badges: string[];
  views?: number;
  downloads?: number;
  uploaded?: string;
}

export interface ProjectDetail extends ProjectSummary {
  code?: string;
  codeLines?: number;
  notes?: string;
  author?: string;
  popularity?: string;
}

export interface GameUpdate {
  name: string;
  version?: string;
  antiCheat?: string;
  updated?: string;
  url?: string;
}

export interface CommunityOffset {
  id: string;
  game: string;
  date?: string;
  fileName?: string;
  downloadUrl?: string;
  author?: string;
  positiveRep?: number;
  negativeRep?: number;
  reports?: number;
}

export interface GuideSummary {
  title: string;
  url: string;
  description?: string;
}

export enum MeetingType {
  GENERAL = 'General',
  USER_INTERVIEW = 'User Interview',
  DAILY_STANDUP = 'Daily Standup',
  SPRINT_PLANNING = 'Sprint Planning',
  BRAINSTORMING = 'Brainstorming',
  SALES_CALL = 'Sales Call',
}

export interface Template {
  id: MeetingType;
  label: string;
  description: string;
  icon: string;
  systemPrompt: string;
}

export interface ProcessingState {
  isRecording: boolean;
  isProcessing: boolean;
  error: string | null;
  duration: number;
}

export interface GeneratedNote {
  markdown: string;
  timestamp: Date;
  type: MeetingType;
}
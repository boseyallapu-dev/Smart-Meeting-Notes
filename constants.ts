import { MeetingType, Template } from './types';
import { 
  MessageSquare, 
  Users, 
  Zap, 
  Target, 
  Lightbulb, 
  Briefcase 
} from 'lucide-react';

export const TEMPLATES: Template[] = [
  {
    id: MeetingType.GENERAL,
    label: "General Meeting",
    description: "Standard notes, key takeaways, and action items.",
    icon: "MessageSquare",
    systemPrompt: `You are an expert executive assistant. Listen to the attached meeting audio.
    Generate a concise summary, a list of discussed topics, and a clear list of action items with owners if mentioned.
    Format the output in clean Markdown.`
  },
  {
    id: MeetingType.USER_INTERVIEW,
    label: "User Interview",
    description: "Capture user pain points, feedback, and feature requests.",
    icon: "Users",
    systemPrompt: `You are a Product Manager's assistant analyzing a user interview.
    Extract the following sections from the audio:
    1. User Background
    2. Key Pain Points (Direct quotes preferred)
    3. Feature Requests / Needs
    4. Sentiment Analysis (Positive/Neutral/Negative)
    Format in Markdown.`
  },
  {
    id: MeetingType.DAILY_STANDUP,
    label: "Daily Standup",
    description: "Track progress, blockers, and today's goals.",
    icon: "Zap",
    systemPrompt: `You are a Scrum Master assistant. Listen to this standup.
    For each speaker, list:
    - What they did yesterday
    - What they are doing today
    - Any blockers mentioned
    Format in a structured Markdown table or list.`
  },
  {
    id: MeetingType.SPRINT_PLANNING,
    label: "Sprint Planning",
    description: "Document scope, estimates, and sprint goals.",
    icon: "Target",
    systemPrompt: `You are an Agile Coach. Document this sprint planning session.
    Identify:
    - The Sprint Goal
    - Tasks/Stories committed to
    - Potential risks discussed
    - Capacity concerns
    Format in Markdown.`
  },
  {
    id: MeetingType.BRAINSTORMING,
    label: "Brainstorming",
    description: "Capture raw ideas, clusters, and next steps.",
    icon: "Lightbulb",
    systemPrompt: `You are a creative facilitator. Listen to this brainstorming session.
    List all distinct ideas generated. Group related ideas into themes.
    Highlight the most enthusiastic or agreed-upon ideas.
    List immediate next steps. Format in Markdown.`
  },
  {
    id: MeetingType.SALES_CALL,
    label: "Sales Call",
    description: "Identify customer needs, objections, and next steps.",
    icon: "Briefcase",
    systemPrompt: `You are a Sales Enablement tool. Analyze this sales call.
    Identify:
    - Customer Budget/Authority/Need/Timing (BANT) if present
    - Key Objections raised
    - Competitors mentioned
    - Agreed next steps
    Format in Markdown.`
  },
];
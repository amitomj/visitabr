export interface UserProfile {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
}

export interface DocumentMetadata {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
  uploadedAt: string;
}

export interface Meeting {
  id: string;
  subject: string;
  projectName: string;
  date: string;
  time: string;
  participants: string[];
  ownerId: string;
  documents: DocumentMetadata[];
  audioStats?: {
    duration: number;
    transcription?: string;
    summary?: string;
    recordings?: {
      id: string;
      audioData: string;
      transcription?: string;
      summary?: string;
      createdAt: string;
    }[];
  };
  createdAt: any;
  updatedAt: any;
}

export interface Participant {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  jobTitle?: string;
  address?: string;
  photoURL?: string;
  ownerId: string;
  createdAt: string;
}

export interface Invite {
  id: string;
  email: string;
  code: string;
  role: 'user' | 'admin';
  status: 'pending' | 'accepted';
  invitedBy: string;
  createdAt: any;
}

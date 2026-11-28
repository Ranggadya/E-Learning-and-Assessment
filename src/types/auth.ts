export interface LearnerUser {
  id: number;
  username: string;
  displayName: string;
  roleTitle: string;
  sessionVersion: number;
}

export interface SignedSessionPayload {
  userId: number;
  sessionVersion: number;
  exp: number;
}

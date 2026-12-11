export interface OwnClientPort {
  clientIdOf(authSubjectId: string): Promise<string | null>;
}

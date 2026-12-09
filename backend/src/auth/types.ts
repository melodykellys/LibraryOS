export interface AuthenticatedUser {
  id: string;
  displayName: string;
  email: string;
  role: "user" | "admin";
}

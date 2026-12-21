/** Resposta de `GET /api/v1/users/me`. */
export interface CurrentUser {
  id: string;
  name: string;
  email: string;
}

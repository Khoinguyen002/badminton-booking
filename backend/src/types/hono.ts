import { User } from '../domain/entities/User.js';

export interface AppEnv {
  Variables: {
    user: User;
  };
}

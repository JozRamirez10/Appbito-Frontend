import { Injectable } from '@angular/core';
import { jwtDecode, JwtPayload } from 'jwt-decode';

const MS_PER_SECOND = 1000;
const EXPIRY_BUFFER_MS = 5000;

@Injectable({
  providedIn: 'root',
})
export class JwtTokenService {

  private jwtToken: string | null = null;

  setToken(token: string | null): void {
    this.jwtToken = token;
  }

  getToken(): string | null {
    return this.jwtToken;
  }

  getDecodeToken<T = JwtPayload>(): T | null {
    if (!this.jwtToken) return null;

    try {
      return jwtDecode<T>(this.jwtToken);
    } catch {
      return null;
    }
  }

  getExpiryTime(): number | null {
    return this.getDecodeToken<JwtPayload>()?.exp ?? null;
  }

  isTokenExpired(): boolean {
    const expiry = this.getExpiryTime();
    if (!expiry) return true;

    return expiry * MS_PER_SECOND - Date.now() < EXPIRY_BUFFER_MS;
  }
}
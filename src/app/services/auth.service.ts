import { HttpClient, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { inject, Injectable, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { Preferences } from '@capacitor/preferences';
import { BehaviorSubject, finalize, firstValueFrom, Observable, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AUTH, ERRORS, GENERAL, HTTP_HEADERS, PATHS } from '../constants/constants';
import { ModalActions } from '../enums/modal.actions.enum';
import { LoginRequest } from '../models/dtos/auth.model';
import { JwtTokenService } from './jwt.token.service';
import { ModalService } from './modal.service';

@Injectable({
  providedIn: 'root',
})
export class AuthService {

  private readonly http = inject(HttpClient);
  private readonly jwtService = inject(JwtTokenService);
  private readonly modalService = inject(ModalService);
  private readonly ngZone = inject(NgZone);
  private readonly router = inject(Router);

  private readonly url = environment.apiUrl;
  private readonly apiUrl = `${this.url}${PATHS.AUTH}`;
  private readonly tokenReady$ = new BehaviorSubject<boolean>(false);

  private isLoggingOut = false;

  async verifyAccount(token: string): Promise<boolean> {
    try {
      await firstValueFrom(
        this.http.get<void>(`${this.apiUrl}${PATHS.VERIFY}`, {
          params: { [AUTH.TOKEN]: token },
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  loginUser(credentials: LoginRequest): Observable<HttpResponse<unknown>> {
    return this.http.post<unknown>(`${this.url}${PATHS.LOGIN}`, credentials, {
      observe: GENERAL.RESPONSE,
      withCredentials: true,
    }).pipe(
      switchMap(async response => {
        await this.extractAndStoreToken(response);
        return response;
      })
    );
  }

  async refreshToken(): Promise<string | null> {
    try {
      const response = await firstValueFrom(
        this.http.post<unknown>(`${this.apiUrl}${PATHS.REFRESH}`, {}, {
          observe: GENERAL.RESPONSE,
          withCredentials: true,
        })
      );

      return await this.extractAndStoreToken(response);
    } catch {
      return null;
    }
  }

  cleanToken(token: string): string {
    return token.replace(AUTH.BEARER, GENERAL.EMPTY_STRING).trim();
  }

  logout(): void {
    if (this.isLoggingOut) return;

    this.isLoggingOut = true;
    this.modalService.showModal(ModalActions.LOADING);

    this.http.post<void>(`${this.apiUrl}${PATHS.LOGOUT}`, {}, {
      withCredentials: true,
    }).pipe(
      finalize(() => {
        this.isLoggingOut = false;
        this.modalService.dismissLoading();
      })
    ).subscribe({
      next: async () => {
        await this.removeSession();
        await this.navigateToLogin();
      },
      error: (err: HttpErrorResponse) => {
        this.forceLogout(err);
      },
    });
  }

  async forceLogout(error?: HttpErrorResponse): Promise<void> {
    await this.removeSession();
    this.modalService.dismissLoading();

    const message = this.extractErrorMessage(error?.error);
    const modalAction = message.includes(AUTH.TOKEN_EXPIRED)
      ? ModalActions.EXPIRED
      : ModalActions.ERROR_SESSION;

    await this.navigateToLogin();
    this.modalService.showModal(modalAction);
  }

  async setToken(token: string): Promise<void> {
    const cleanToken = this.cleanToken(token);
    await Preferences.set({ key: AUTH.TOKEN, value: cleanToken });
    this.jwtService.setToken(cleanToken);
    this.tokenReady$.next(true);
  }

  async getToken(): Promise<string | null> {
    let token = this.jwtService.getToken();

    if (!token) {
      const storedToken = await Preferences.get({ key: AUTH.TOKEN });
      token = storedToken.value ?? null;
      if (token) {
        this.jwtService.setToken(token);
      }
    }

    this.tokenReady$.next(Boolean(token));
    return token;
  }

  isTokenReady$(): Observable<boolean> {
    return this.tokenReady$.asObservable();
  }

  getPayload() {
    return this.jwtService.getDecodeToken();
  }

  isExpired(): boolean {
    return this.jwtService.isTokenExpired();
  }

  async removeSession(): Promise<void> {
    await Preferences.remove({ key: AUTH.TOKEN });
    this.jwtService.setToken(null);
    this.tokenReady$.next(false);
  }

  private async extractAndStoreToken(response: HttpResponse<unknown>): Promise<string | null> {
    const token = response.headers.get(HTTP_HEADERS.AUTHORIZATION);
    if (!token) return null;

    await this.setToken(token);
    return this.jwtService.getToken();
  }

  private navigateToLogin(): Promise<boolean> {
    return this.ngZone.run(() =>
      this.router.navigateByUrl(PATHS.LOGIN, { replaceUrl: true })
    );
  }

  private extractErrorMessage(body: unknown): string {
    if (typeof body === 'string') return body;

    if (typeof body === 'object' && body !== null && ERRORS.ERROR_KEY in body) {
      const value = (body as Record<string, unknown>)[ERRORS.ERROR_KEY];
      return typeof value === 'string' ? value : GENERAL.EMPTY_STRING;
    }

    return GENERAL.EMPTY_STRING;
  }
}
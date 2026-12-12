import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, map, Observable, of, switchMap, tap } from 'rxjs';
import { GENERAL, PATHS } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { DeleteUserRequest, UpdatePasswordRequest, UpdateUserRequest, User } from 'src/app/models/dtos/user.model';
import { ModalService } from 'src/app/services/modal.service';
import { UserService } from 'src/app/services/user.service';
import { catchAndNotify, hasNotErrorInterceptors, notifyError } from 'src/app/utils/helpers';

const BLOB_URL_PREFIX = 'blob:';

@Injectable({
  providedIn: 'root',
})
export class UserState {

  private readonly userService = inject(UserService);
  private readonly modalService = inject(ModalService);
  private readonly router = inject(Router);

  readonly user = signal<User | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isUploadingImage = signal<boolean>(false);

  loadMe(): void {
    if (this.isLoading()) return;

    this.isLoading.set(true);

    this.userService.getMe().pipe(
      switchMap(userData => this.attachUserImage(userData)),
      finalize(() => this.isLoading.set(false))
    ).subscribe({
      next: userData => this.user.set(userData),
      error: (err: HttpErrorResponse) => {
        notifyError(err, ModalActions.ERROR_USER_LOADING, this.modalService);
        if (hasNotErrorInterceptors(err)) {
          this.router.navigate([PATHS.DAILY_HABITS]);
        }
      },
    });
  }

  updateProfileData(payload: UpdateUserRequest): Observable<User> {
    return this.userService.updateMe(payload).pipe(
      tap(updatedUser => {
        const currentImage = this.user()?.image;
        this.user.set({ ...updatedUser, image: currentImage });
      }),
      catchAndNotify(ModalActions.ERROR_SAVE, this.modalService, true)
    );
  }

  uploadProfileImage(file: File): void {
    if (this.isUploadingImage()) return;

    this.isUploadingImage.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.userService.uploadProfileImage(file).pipe(
      switchMap(updatedUser => this.attachUserImage(updatedUser)),
      finalize(() => {
        this.isUploadingImage.set(false);
        this.modalService.dismissLoading();
      })
    ).subscribe({
      next: updatedUser => {
        this.user.set(updatedUser);
        this.modalService.showModal(ModalActions.EDIT);
      },
      error: (err: HttpErrorResponse) => {
        notifyError(err, ModalActions.ERROR_IMAGE, this.modalService);
      },
    });
  }

  updatePassword(payload: UpdatePasswordRequest): Observable<void> {
    return this.userService.updatePassword(payload).pipe(
      catchAndNotify(ModalActions.ERROR_SAVE, this.modalService, true)
    );
  }

  deleteAccount(payload: DeleteUserRequest): Observable<void> {
    return this.userService.deleteWithPassword(payload).pipe(
      catchAndNotify(ModalActions.ERROR_DELETE, this.modalService, true)
    );
  }

  clearUser(): void {
    this.revokeCurrentImageBlob();
    this.user.set(null);
  }

  private attachUserImage(user: User): Observable<User> {
    if (!user.image) {
      this.revokeCurrentImageBlob();
      return of(user);
    }

    return this.userService.getMyImage().pipe(
      map(blob => {
        this.revokeCurrentImageBlob();
        return { ...user, image: URL.createObjectURL(blob) };
      }),
      catchError(() => {
        this.revokeCurrentImageBlob();
        return of({ ...user, image: GENERAL.EMPTY_STRING });
      })
    );
  }

  private revokeCurrentImageBlob(): void {
    const currentImage = this.user()?.image;
    if (currentImage?.startsWith(BLOB_URL_PREFIX)) {
      URL.revokeObjectURL(currentImage);
    }
  }
}
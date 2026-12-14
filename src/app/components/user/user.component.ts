import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonModal, IonRefresher, IonRefresherContent, IonRouterLink, IonSpinner } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowBackOutline, cameraOutline, checkmarkOutline, closeOutline, cloudUploadOutline, createOutline, lockClosedOutline, mailOutline, personOutline, trashOutline } from 'ionicons/icons';
import { UserViewRefresh } from 'src/app/classes/refresh/user.view.refresh';
import { APP, ASSETS, ERRORS, GENERAL, PATHS } from 'src/app/constants/constants';
import { formatFileSize } from 'src/app/utils/helpers';
import { UserFormDataComponent } from '../user.form.data/user.form.data.component';
import { UserFormDeleteComponent } from '../user.form.delete/user.form.delete.component';
import { UserFormPasswordComponent } from '../user.form.password/user.form.password.component';

const USER_TABS = {
  DATA: 'data',
  PASSWORD: 'password',
  DELETE: 'delete',
} as const;

type UserTabId = (typeof USER_TABS)[keyof typeof USER_TABS];

interface UserTabOption {
  readonly id: UserTabId;
  readonly label: string;
  readonly shortLabel: string;
  readonly subtitle: string;
  readonly icon: string;
  readonly isDanger?: boolean;
}

const ALLOWED_IMAGE_TYPES_SET: ReadonlySet<string> = new Set(APP.ALLOWED_IMAGE_TYPES);
const MAX_IMAGE_SIZE_BYTES = APP.MAX_IMAGE_SIZE_MB * APP.SIZE_KB * APP.SIZE_KB;

const TAB_CONFIG: Record<UserTabId, UserTabOption> = {
  [USER_TABS.DATA]: {
    id: USER_TABS.DATA,
    label: 'Personal Data',
    shortLabel: 'Data',
    subtitle: 'Update your name and birth date',
    icon: 'person-outline',
  },
  [USER_TABS.PASSWORD]: {
    id: USER_TABS.PASSWORD,
    label: 'Password',
    shortLabel: 'Password',
    subtitle: 'Update your password to keep your account secure',
    icon: 'lock-closed-outline',
  },
  [USER_TABS.DELETE]: {
    id: USER_TABS.DELETE,
    label: 'Delete Account',
    shortLabel: 'Delete',
    subtitle: 'Permanently remove your account and all habit history',
    icon: 'trash-outline',
    isDanger: true,
  },
};

const TAB_OPTIONS: readonly UserTabOption[] = Object.values(TAB_CONFIG);

@Component({
  selector: 'app-user',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonContent,
    IonIcon,
    IonModal,
    IonRefresher,
    IonRefresherContent,
    IonRouterLink,
    IonSpinner,
    RouterLink,
    UserFormDataComponent,
    UserFormPasswordComponent,
    UserFormDeleteComponent,
  ],
  templateUrl: './user.component.html',
  styleUrls: ['./user.component.scss'],
})
export class UserComponent extends UserViewRefresh {

  private readonly destroyRef = inject(DestroyRef);

  readonly tabs = TAB_OPTIONS;
  readonly tabIds = USER_TABS;
  readonly backRoute = PATHS.DAILY_HABITS;
  readonly acceptedImageTypes = APP.ALLOWED_IMAGE_TYPES.join(',');
  readonly maxImageSizeMb = APP.MAX_IMAGE_SIZE_MB;

  readonly activeTab = signal<UserTabId>(USER_TABS.DATA);
  readonly isEditingData = signal<boolean>(false);
  readonly isModalOpen = signal<boolean>(false);
  readonly selectedFile = signal<File | null>(null);
  readonly previewUrl = signal<string | null>(null);
  readonly fileError = signal<string | null>(null);

  readonly currentTabOption = computed<UserTabOption>(
    () => TAB_CONFIG[this.activeTab()]
  );

  readonly currentAvatar = computed<string>(
    () => this.userState.user()?.image || ASSETS.DEFAULT_AVATAR
  );

  readonly selectedFileSize = computed<string | null>(() => {
    const file = this.selectedFile();
    return file ? formatFileSize(file.size) : null;
  });

  constructor() {
    super();
    addIcons({ alertCircleOutline, arrowBackOutline, cameraOutline, checkmarkOutline, closeOutline, 
       cloudUploadOutline, createOutline, lockClosedOutline, mailOutline, personOutline, 
       trashOutline
    });

    this.destroyRef.onDestroy(() => this.revokePreviewUrl());
  }

  override loadData(): void {
    this.userState.loadMe();
  }

  selectTab(tab: UserTabId): void {
    if (tab === this.activeTab()) return;
    this.activeTab.set(tab);
    this.isEditingData.set(false);
  }

  openImageModal(): void {
    if (this.userState.isUploadingImage()) return;
    this.isModalOpen.set(true);
  }

  closeImageModal(): void {
    this.isModalOpen.set(false);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = GENERAL.EMPTY_STRING;

    if (!file) {
      this.setFileError(ERRORS.NO_FILE_SELECTED_ERROR);
      return;
    }

    if (!ALLOWED_IMAGE_TYPES_SET.has(file.type)) {
      this.setFileError(ERRORS.INVALID_FILE_ERROR);
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      this.setFileError(ERRORS.FILE_TOO_LARGE_ERROR);
      return;
    }

    this.revokePreviewUrl();
    this.fileError.set(null);
    this.selectedFile.set(file);
    this.previewUrl.set(URL.createObjectURL(file));
  }

  onSaveImage(): void {
    const file = this.selectedFile();
    if (!file || this.userState.isUploadingImage()) return;

    this.userState.uploadProfileImage(file);
    this.closeImageModal();
  }

  onModalDismiss(): void {
    this.closeImageModal();
    this.resetFileSelection();
  }

  private setFileError(error: string): void {
    this.resetFileSelection();
    this.fileError.set(error);
  }

  private resetFileSelection(): void {
    this.revokePreviewUrl();
    this.selectedFile.set(null);
    this.fileError.set(null);
  }

  private revokePreviewUrl(): void {
    const currentUrl = this.previewUrl();
    if (currentUrl) {
      URL.revokeObjectURL(currentUrl);
      this.previewUrl.set(null);
    }
  }
}
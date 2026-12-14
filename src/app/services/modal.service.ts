import { inject, Injectable } from '@angular/core';
import { AlertController, LoadingController, ToastController } from '@ionic/angular/standalone';
import { AlertOptions, SpinnerTypes } from '@ionic/core';
import { addIcons } from 'ionicons';
import { alertCircleOutline, checkmarkCircleOutline, informationCircleOutline } from 'ionicons/icons';
import { ALERTS, APP, GENERAL, LOADING, MODAL_MESSAGES, MODAL_TITLES, MODAL_VARIANTS, SPINNERS, TOAST } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { ModalPresent } from 'src/app/enums/modal.present.enum';

export type ModalVariant = (typeof MODAL_VARIANTS)[keyof typeof MODAL_VARIANTS];

type ModalConfig =
  | { type: ModalPresent.LOADING; message: string; spinner: SpinnerTypes }
  | { type: ModalPresent.TOAST; message: string; variant: ModalVariant }
  | { type: ModalPresent.ALERT; title?: string; message?: string; variant: ModalVariant };

interface DismissibleOverlay {
  present(): Promise<void>;
  dismiss(): Promise<boolean>;
  onDidDismiss(): Promise<unknown>;
  remove(): void;
}

class OverlaySlot<T extends DismissibleOverlay> {
  private current: T | null = null;
  private token = 0;
  private pending = false;

  get isOpen(): boolean {
    return this.current !== null || this.pending;
  }

  async open(create: () => Promise<T>): Promise<T | null> {
    const token = ++this.token;
    this.pending = true;

    try {
      await this.dismissCurrent();

      const overlay = await create();
      if (token !== this.token) {
        overlay.remove();
        return null;
      }

      this.current = overlay;
      overlay.onDidDismiss().then(() => {
        if (this.current === overlay) {
          this.current = null;
        }
      });

      await overlay.present();

      if (token !== this.token) {
        if (this.current === overlay) {
          this.current = null;
        }
        await overlay.dismiss().catch(() => undefined);
        return null;
      }

      return overlay;
    } finally {
      if (token === this.token) {
        this.pending = false;
      }
    }
  }

  async dismiss(): Promise<void> {
    this.token++;
    this.pending = false;
    await this.dismissCurrent();
  }

  private async dismissCurrent(): Promise<void> {
    const previous = this.current;
    if (!previous) return;

    this.current = null;
    await previous.dismiss().catch(() => undefined);
  }
}

const loading = (message: string, spinner: SpinnerTypes): ModalConfig => ({
  type: ModalPresent.LOADING,
  message,
  spinner,
});

const toast = (message: string, variant: ModalVariant): ModalConfig => ({
  type: ModalPresent.TOAST,
  message,
  variant,
});

const alert = ( title?: string, message?: string, variant: ModalVariant = MODAL_VARIANTS.ERROR)
  : ModalConfig => ({
  type: ModalPresent.ALERT,
  title,
  message,
  variant,
});

const ACTION_CONFIG: Record<ModalActions, ModalConfig> = {
  [ModalActions.LOADING]:       loading(MODAL_MESSAGES.LOADING, SPINNERS.CRESCENT),
  [ModalActions.CREATING_USER]: loading(MODAL_MESSAGES.CREATING_USER, SPINNERS.CIRCLES),

  [ModalActions.CREATE]:        toast(MODAL_MESSAGES.CREATE, MODAL_VARIANTS.SUCCESS),
  [ModalActions.EDIT]:          toast(MODAL_MESSAGES.EDIT, MODAL_VARIANTS.SUCCESS),
  [ModalActions.EDIT_PASSWORD]: toast(MODAL_MESSAGES.EDIT_PASSWORD, MODAL_VARIANTS.SUCCESS),
  [ModalActions.DELETE]:        toast(MODAL_MESSAGES.DELETE, MODAL_VARIANTS.SUCCESS),
  [ModalActions.USER_CREATED]:  toast(MODAL_MESSAGES.USER_CREATED, MODAL_VARIANTS.SUCCESS),
  [ModalActions.USER_REMOVED]:  toast(MODAL_MESSAGES.USER_REMOVED, MODAL_VARIANTS.SUCCESS),
  [ModalActions.EXIT]:          toast(MODAL_MESSAGES.EXIT, MODAL_VARIANTS.SUCCESS),

  [ModalActions.ERROR_SAVE]:                toast(MODAL_MESSAGES.ERROR_SAVE, MODAL_VARIANTS.ERROR),
  [ModalActions.ERROR_DELETE]:              toast(MODAL_MESSAGES.ERROR_DELETE, MODAL_VARIANTS.ERROR),
  [ModalActions.ERROR_USER_LOADING]:        toast(MODAL_MESSAGES.ERROR_USER_LOADING, MODAL_VARIANTS.ERROR),
  [ModalActions.ERROR_HABITS_LOADING]:      toast(MODAL_MESSAGES.ERROR_HABITS_LOADING, MODAL_VARIANTS.ERROR),
  [ModalActions.ERROR_HABIT_PROGRESS_SAVE]: toast(MODAL_MESSAGES.ERROR_HABIT_PROGRESS_SAVE, MODAL_VARIANTS.ERROR),
  [ModalActions.ERROR_IMAGE]:               toast(MODAL_MESSAGES.ERROR_IMAGE, MODAL_VARIANTS.ERROR),

  [ModalActions.EXPIRED]:          alert(MODAL_TITLES.EXPIRED, MODAL_MESSAGES.EXPIRED),
  [ModalActions.ERROR_SESSION]:    alert(MODAL_TITLES.ERROR_SESSION, MODAL_MESSAGES.ERROR_SESSION),
  [ModalActions.ERROR_CONNECTION]: alert(MODAL_TITLES.ERROR_CONNECTION, MODAL_MESSAGES.ERROR_CONNECTION),
  [ModalActions.ERROR_SERVER]:     alert(MODAL_TITLES.ERROR_SERVER, MODAL_MESSAGES.ERROR_SERVER),

  [ModalActions.CUSTOM]:           alert(undefined, undefined, MODAL_VARIANTS.DEFAULT),
};

const TOAST_ICONS: Record<ModalVariant, string> = {
  [MODAL_VARIANTS.SUCCESS]: 'checkmark-circle-outline',
  [MODAL_VARIANTS.ERROR]: 'alert-circle-outline',
  [MODAL_VARIANTS.DEFAULT]: 'information-circle-outline',
};

@Injectable({
  providedIn: 'root',
})
export class ModalService {

  private readonly alertCtrl = inject(AlertController);
  private readonly toastCtrl = inject(ToastController);
  private readonly loadingCtrl = inject(LoadingController);

  private readonly loadingSlot = new OverlaySlot<HTMLIonLoadingElement>();
  private readonly toastSlot = new OverlaySlot<HTMLIonToastElement>();
  private readonly alertSlot = new OverlaySlot<HTMLIonAlertElement>();

  constructor() {
    addIcons({ checkmarkCircleOutline, alertCircleOutline, informationCircleOutline });
  }

  async showModal(
    action: ModalActions,
    customTitle?: string,
    customText?: string,
    customVariant?: ModalVariant
  ): Promise<void> {
    const config = ACTION_CONFIG[action];
    if (!config) return;

    switch (config.type) {
      case ModalPresent.LOADING:
        await this.loadingSlot.open(() =>
          this.loadingCtrl.create({
            message: customText || config.message,
            spinner: config.spinner,
            backdropDismiss: false,
            cssClass: LOADING.CSS_CLASS,
          })
        );
        break;

      case ModalPresent.TOAST: {
        const variant = customVariant ?? config.variant;
        await this.toastSlot.open(() =>
          this.toastCtrl.create({
            message: customText || config.message,
            icon: TOAST_ICONS[variant],
            duration: TOAST.DURATION,
            position: TOAST.TOP_POSITION,
            cssClass: [TOAST.CSS_CLASS, variant],
          })
        );
        break;
      }

      case ModalPresent.ALERT:
        await this.openAlert(
          {
            header: customTitle || config.title || GENERAL.EMPTY_STRING,
            message: customText || config.message || GENERAL.EMPTY_STRING,
            buttons: [{ text: APP.OK, cssClass: ALERTS.CSS_CLASS_CONFIRM }],
          },
          customVariant ?? config.variant
        );
        break;
    }
  }

  async confirmDelete(): Promise<boolean> {
    const alertEl = await this.openAlert(
      {
        header: ALERTS.DELETE_TITLE,
        message: ALERTS.DELETE_MESSAGE,
        buttons: [
          { text: APP.CANCEL, role: ALERTS.ROLE_CANCEL, cssClass: ALERTS.CSS_CLASS_CANCEL },
          { text: ALERTS.CONFIRM_DELETE, role: ALERTS.ROLE_CONFIRM, cssClass: ALERTS.CSS_CLASS_CONFIRM },
        ],
      },
      MODAL_VARIANTS.ERROR
    );

    if (!alertEl) return false;

    const { role } = await alertEl.onDidDismiss();
    return role === ALERTS.ROLE_CONFIRM;
  }

  dismissLoading(): Promise<void> {
    return this.loadingSlot.dismiss();
  }

  isAlertVisible(): boolean {
    return this.alertSlot.isOpen;
  }

  private openAlert(
    options: Pick<AlertOptions, 'header' | 'message' | 'buttons'>,
    variant: ModalVariant
  ): Promise<HTMLIonAlertElement | null> {
    return this.alertSlot.open(() =>
      this.alertCtrl.create({
        ...options,
        cssClass: [ALERTS.CSS_CLASS, variant],
      })
    );
  }
}
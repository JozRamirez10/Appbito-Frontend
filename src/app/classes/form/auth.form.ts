import { DestroyRef, Directive, inject } from '@angular/core';
import { RefresherCustomEvent, ViewWillEnter } from '@ionic/angular/standalone';
import { APP } from '../../constants/constants';
import { ModalService } from '../../services/modal.service';
import { BaseForm } from './base.form';

@Directive()
export abstract class AuthForm extends BaseForm implements ViewWillEnter {

  protected readonly modalService = inject(ModalService);
  private readonly destroyRef = inject(DestroyRef);

  private refreshTimerId: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    super();
    this.destroyRef.onDestroy(() => this.clearRefreshTimer());
  }

  ionViewWillEnter(): void {
    this.enterOnView();
  }

  doRefresh(event: RefresherCustomEvent): void {
    this.enterOnView();
    this.clearRefreshTimer();
    this.refreshTimerId = setTimeout(() => {
      this.refreshTimerId = null;
      event.target.complete();
    }, APP.TIME_REFRESH_MS);
  }

  protected enterOnView(): void {
    this.resetForm();
    this.modalService.dismissLoading();
  }

  protected resetForm(): void {
    this.clearErrors();
  }

  private clearRefreshTimer(): void {
    if (this.refreshTimerId !== null) {
      clearTimeout(this.refreshTimerId);
      this.refreshTimerId = null;
    }
  }
}
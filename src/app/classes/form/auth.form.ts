import { DestroyRef, Directive, inject } from '@angular/core';
import { RefresherCustomEvent, ViewWillEnter } from '@ionic/angular/standalone';
import { APP } from '../../constants/constants';
import { BaseForm } from './base.form';

@Directive()
export abstract class AuthForm<TForm extends object> extends BaseForm<TForm> 
  implements ViewWillEnter {

  private readonly destroyRef = inject(DestroyRef);

  private refreshTimerId: ReturnType<typeof setTimeout> | null = null;

  constructor(initialForm: Readonly<TForm>) {
    super(initialForm);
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

  private clearRefreshTimer(): void {
    if (this.refreshTimerId !== null) {
      clearTimeout(this.refreshTimerId);
      this.refreshTimerId = null;
    }
  }
}
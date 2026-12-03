import { DatePipe } from '@angular/common';
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { IonIcon, ModalController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, calendarOutline, checkmarkCircle, checkmarkOutline, closeOutline, documentTextOutline, removeOutline, trashOutline } from 'ionicons/icons';
import { finalize, Observable } from 'rxjs';
import { GENERAL, MODAL_CONTROLLER } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { CreateHabitProgressRequest, HabitProgress, UpdateHabitProgressRequest } from 'src/app/models/dtos/habit.progress.model';
import { ModalService } from 'src/app/services/modal.service';
import { HabitState } from 'src/app/states/habit.state';
import { getHabitColor } from 'src/app/utils/habit.colors';
import { formatDateToString } from 'src/app/utils/helpers';

const DEFAULT_TITLE = 'Record progress';

@Component({
  selector: 'app-detail-habit-progress',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, IonIcon],
  templateUrl: './detail.habit.progress.component.html',
  styleUrls: ['./detail.habit.progress.component.scss'],
})
export class DetailHabitProgressComponent implements OnInit {

  readonly edit = input<boolean>(false);
  readonly habitId = input.required<number>();
  readonly day = input.required<Date | null>();
  readonly monthProgress = input<HabitProgress[]>([]);

  private readonly habitState = inject(HabitState);
  private readonly modalController = inject(ModalController);
  private readonly modalService = inject(ModalService);

  private formattedDate: string = GENERAL.EMPTY_STRING;

  readonly habitName = computed<string>(() =>
    this.habitState.habits().find(h => h.id === this.habitId())?.name ?? DEFAULT_TITLE
  );
  readonly habitColor = computed<string>(() => getHabitColor(this.habitId()));

  readonly progressId = signal<number | undefined>(undefined);
  readonly timesPerformed = signal<number>(0);
  readonly note = signal<string>(GENERAL.EMPTY_STRING);
  readonly isSubmitting = signal<boolean>(false);

  constructor() {
    addIcons({ closeOutline, calendarOutline, addOutline, removeOutline, documentTextOutline, 
      checkmarkOutline, checkmarkCircle, trashOutline
    });
  }

  ngOnInit(): void {
    const selectedDay = this.day();
    if (!selectedDay) return;

    this.formattedDate = formatDateToString(selectedDay);
    const existing = this.monthProgress().find(p => p.date === this.formattedDate);

    this.progressId.set(existing?.id);
    this.timesPerformed.set(existing?.timesPerformed ?? 0);
    this.note.set(existing?.note ?? GENERAL.EMPTY_STRING);
  }

  setDone(increment: number): void {
    this.timesPerformed.update(current => Math.max(0, current + increment));
  }

  onNoteInput(event: Event): void {
    this.note.set((event.target as HTMLTextAreaElement).value);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (this.isSubmitting()) return;

    const times = this.timesPerformed();
    const note = this.note().trim();

    if (times <= 0 && note.length === 0) {
      this.modalService.showModal(ModalActions.ERROR_HABIT_PROGRESS_SAVE);
      return;
    }

    const id = this.progressId();
    if (!id && !this.formattedDate) return;

    const payload: CreateHabitProgressRequest | UpdateHabitProgressRequest = id
      ? { timesPerformed: times, note }
      : { habitId: this.habitId(), date: this.formattedDate, timesPerformed: times, note };

    this.executeRequest(
      this.habitState.saveHabitProgress(this.habitId(), id, payload),
      ModalActions.EDIT
    );
  }

  onDeleteHabitProgress(): void {
    const id = this.progressId();
    if (!id || this.isSubmitting()) return;

    this.executeRequest(
      this.habitState.deleteHabitProgress(this.habitId(), id),
      ModalActions.DELETE
    );
  }

  closeHabitProgressCanvas(): void {
    this.modalController.dismiss(null, MODAL_CONTROLLER.CANCEL);
  }

  private executeRequest(
    request$: Observable<unknown>,
    successAction: ModalActions
  ): void {
    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    request$.pipe(
      finalize(() => {
        this.isSubmitting.set(false);
        this.modalService.dismissLoading();
      })
    ).subscribe({
      next: () => {
        this.modalController.dismiss(null, MODAL_CONTROLLER.SUCCESS);
        this.modalService.showModal(successAction);
      },
      error: (err: HttpErrorResponse) => this.validateErrorToCloseModal(err),
    });
  }

  private validateErrorToCloseModal(err: HttpErrorResponse): void {
    if (err?.status === HttpStatusCode.Unauthorized || err?.status === HttpStatusCode.Forbidden) {
      this.closeHabitProgressCanvas();
    }
  }
}
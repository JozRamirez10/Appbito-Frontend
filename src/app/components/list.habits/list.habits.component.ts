import { ChangeDetectionStrategy, Component, effect, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRefresher, IonRefresherContent, IonRouterLink, IonSpinner } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, arrowBackOutline, listOutline } from 'ionicons/icons';
import { HabitViewRefresh } from 'src/app/classes/refresh/habit.view.refresh';
import { DetailHabitComponent } from 'src/app/components/detail.habit/detail.habit.component';
import { getTwoMonthlyRangesForDate } from 'src/app/utils/helpers';

@Component({
  selector: 'app-list-habits',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonContent,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonSpinner,
    RouterLink,
    IonRouterLink,
    DetailHabitComponent,
  ],
  templateUrl: './list.habits.component.html',
  styleUrls: ['./list.habits.component.scss'],
})
export class ListHabitsComponent extends HabitViewRefresh {

  readonly habits = this.habitState.habits;
  readonly isLoading = this.habitState.isLoading;

  constructor() {
    super();
    addIcons({ arrowBackOutline, addOutline, listOutline });

    effect(() => {
      const currentHabits = this.habits();
      untracked(() => this.habitState.loadMissingStreaks(currentHabits));
    });
  }

  override loadData(): void {
    const ranges = getTwoMonthlyRangesForDate(new Date());
    this.habitState.loadHabitsWithProgress(ranges.start, ranges.end);
  }
}
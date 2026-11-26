import { AfterViewChecked, Component, ElementRef, Input, NgZone, OnChanges, OnDestroy, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { toastError } from '../../shared/swal';
import { BizService } from './biz.service';
import { ChatMessage } from './biz-models';

/** Ready-made lines a dispatcher sends most (kind "text", like the apps' own). */
const QUICK = [
  'Bonjour, où en êtes-vous ?',
  'Merci de nous prévenir à l’arrivée.',
  'Le client est prévenu.',
  'Merci, bonne route !',
];

/**
 * Live chat with the trip's driver: chats/{dealId}/messages, the same
 * conversation the driver sees in Shnell Driver (and the client app uses).
 * Open while the deal is live; read-only once the trip is closed.
 */
@Component({
  selector: 'app-biz-chat',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="bc">
      <div class="bc-list" #list>
        <div class="bz-empty" *ngIf="!messages.length">
          {{ open ? 'Écrivez au chauffeur : il reçoit le message dans Shnell Driver.' : 'Aucun message.' }}
        </div>
        <div *ngFor="let m of messages; trackBy: trackId" class="bc-msg" [class.bc-msg--me]="m.senderId === me">
          <span class="bc-bubble">{{ m.text }}</span>
          <span class="bc-time">{{ m.pending ? 'Envoi…' : (m.at | date:'HH:mm') }}</span>
        </div>
      </div>
      <ng-container *ngIf="open; else closed">
        <div class="bc-quick">
          <button type="button" class="bz-chip" *ngFor="let q of quick" (click)="send(q)">{{ q }}</button>
        </div>
        <form class="bc-form" (ngSubmit)="send(text)">
          <input class="bz-input" name="msg" [(ngModel)]="text" maxlength="1000" placeholder="Message au chauffeur…" autocomplete="off" aria-label="Message au chauffeur">
          <button class="bz-btn bz-btn--primary" type="submit" [disabled]="!text.trim()"><i class="bi bi-send-fill"></i></button>
        </form>
      </ng-container>
      <ng-template #closed><p class="bz-dim bc-closed">Trajet terminé : la discussion est fermée.</p></ng-template>
    </div>
  `,
  styles: [`
    .bc { display: flex; flex-direction: column; gap: 8px; }
    .bc-list { max-height: 300px; min-height: 120px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding: 4px 2px; }
    .bc-msg { display: flex; flex-direction: column; align-items: flex-start; max-width: 85%; }
    .bc-msg--me { align-self: flex-end; align-items: flex-end; }
    .bc-bubble { background: var(--sh-card-2); border: 1px solid var(--sh-line); border-radius: 12px 12px 12px 4px; padding: 7px 11px; font-size: 0.84rem; color: var(--sh-ink-900); white-space: pre-wrap; word-break: break-word; }
    .bc-msg--me .bc-bubble { background: var(--sh-amber-500); border-color: var(--sh-amber-500); color: #17140D; border-radius: 12px 12px 4px 12px; }
    .bc-time { font-size: 0.66rem; color: var(--sh-ink-400); margin-top: 2px; }
    .bc-quick { display: flex; flex-wrap: wrap; gap: 6px; }
    .bc-form { display: flex; gap: 6px; }
    .bc-closed { margin: 0; }
  `],
  styleUrls: ['./biz.css'],
})
export class BizChatComponent implements OnChanges, AfterViewChecked, OnDestroy {
  @Input() dealId = '';
  /** false once the deal is closed (the rules refuse new messages then). */
  @Input() open = true;
  @ViewChild('list') list?: ElementRef<HTMLDivElement>;

  private biz = inject(BizService);
  private zone = inject(NgZone);
  messages: ChatMessage[] = [];
  text = '';
  readonly quick = QUICK;
  private stop: () => void = () => {};
  private lastCount = 0;

  get me(): string { return this.biz.uid; }

  ngOnChanges(): void {
    this.stop();
    this.messages = [];
    if (!this.dealId) return;
    this.stop = this.biz.watchMessages(this.dealId, (m) => this.zone.run(() => {
      this.messages = m;
      this.biz.markRead(this.dealId);
    }));
  }

  ngAfterViewChecked(): void {
    if (this.list && this.messages.length !== this.lastCount) {
      this.lastCount = this.messages.length;
      this.list.nativeElement.scrollTop = this.list.nativeElement.scrollHeight;
    }
  }

  ngOnDestroy(): void { this.stop(); }

  async send(text: string): Promise<void> {
    const t = text.trim();
    if (!t || !this.dealId) return;
    this.text = '';
    try {
      await this.biz.sendMessage(this.dealId, t);
    } catch (e: any) {
      this.text = t;
      toastError('Message non envoyé', e?.code === 'permission-denied' ? 'La discussion est fermée pour ce trajet.' : e?.message);
    }
  }

  trackId(_: number, m: ChatMessage): string { return m.id; }
}

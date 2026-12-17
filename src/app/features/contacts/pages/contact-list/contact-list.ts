import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ContactService } from '../../../../core/api/contact.service';
import { ContactItem } from '../../model/contact.model';
import { ContactsResponse } from '../../model/contacts-response.model';

type SortDirection = 'ASC' | 'DESC';

@Component({
  selector: 'app-contact-list',
  imports: [
    RouterLink
  ],
  templateUrl: './contact-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactList implements OnInit {
  private contactService = inject(ContactService);
  private readonly destroyRef = inject(DestroyRef);

  readonly contacts = signal<ContactItem[]>([]);
  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly sortColumn = signal<string>('displayName');
  readonly sortDirection = signal<SortDirection>('ASC');

  readonly totalItems = signal(0);
  readonly currentPage = signal(0);
  readonly totalPages = signal(0);
  readonly pageSize = signal(25);

  ngOnInit(): void {
    this.loadContacts();
  }

  previousPage(): void {
    if (this.loading() || this.currentPage() <= 0) return;
    this.currentPage.update(page => page - 1);
    this.loadContacts();
  }

  nextPage(): void {
    if (this.loading() || this.currentPage() >= this.totalPages() - 1) return;
    this.currentPage.update(page => page + 1);
    this.loadContacts();
  }

  changePageSize(event: Event): void {
    if (this.loading()) return;

    const select = event.target as HTMLSelectElement;
    const newSize = Number(select.value);

    if (![10, 25, 50, 100].includes(newSize)) return;

    this.pageSize.set(newSize);
    this.currentPage.set(0);
    this.loadContacts();
  }

  sortBy(column: string): void {
    if (this.loading()) return;

    if (this.sortColumn() === column) {
      this.sortDirection.update(direction => direction === 'ASC' ? 'DESC' : 'ASC');
    } else {
      this.sortColumn.set(column);
      this.sortDirection.set('ASC');
    }

    this.currentPage.set(0);
    this.loadContacts();
  }

  private loadContacts(): void {
    this.loading.set(true);
    this.error.set(null);

    this.contactService.getContacts({
      pageNumber: this.currentPage(),
      pageSize: this.pageSize(),
      orderBy: this.sortColumn(),
      orderDirection: this.sortDirection()
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (response: ContactsResponse) => {
          this.contacts.set(response.data);
          this.totalItems.set(response.totalItems);
          this.currentPage.set(response.currentPage);
          this.totalPages.set(response.totalPages);
        },
        error: (error) => {
          console.error('Failed to load contacts', error);
          this.error.set('Unable to load contacts. Please try again.');
        },
      });
  }
}
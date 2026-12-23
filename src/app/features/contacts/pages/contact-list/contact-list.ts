import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, Observable, of, Subject, switchMap, tap } from 'rxjs';
import { ContactService } from '../../../../core/api/contact.service';
import { ContactItem } from '../../model/contact.model';
import { ContactsResponse } from '../../model/contacts-response.model';
import { DeleteConfirmation } from '../../popups/delete-confirmation/delete-confirmation';
import { HttpErrorResponse } from '@angular/common/http';

type SortDirection = 'ASC' | 'DESC';

interface ContactQuery {
  searchText: string;
  pageNumber: number;
  pageSize: number;
  orderBy: string;
  orderDirection: SortDirection;
}

interface ContactResult {
  contacts: ContactItem[];
  totalItems: number;
  currentPage: number;
  totalPages: number;
}

@Component({
  selector: 'app-contact-list',
  imports: [
    RouterLink,
    DeleteConfirmation
  ],
  templateUrl: './contact-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactList implements OnInit {
  private readonly contactService = inject(ContactService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput$ = new Subject<string>();
  private readonly query$ = new Subject<ContactQuery>();

  readonly contacts = signal<ContactItem[]>([]);
  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  readonly contactToDelete = signal<ContactItem | null>(null);
  readonly deleting = signal(false);
  readonly deleteError = signal<string | null>(null);

  readonly sortColumn = signal<string>('displayName');
  readonly sortDirection = signal<SortDirection>('ASC');

  readonly searchText = signal('');
  readonly searching = signal(false);

  readonly totalItems = signal(0);
  readonly currentPage = signal(0);
  readonly totalPages = signal(0);
  readonly pageSize = signal(25);

  readonly previousPageDisabled = computed(() =>
    this.loading() || this.searching() || !!this.searchText() || this.currentPage() <= 0,
  );

  readonly nextPageDisabled = computed(() =>
      this.loading() || this.searching() || !!this.searchText() || this.currentPage() >= this.totalPages() - 1,
  );

  private deleteTrigger: HTMLButtonElement | null = null;

  ngOnInit(): void {
    this.initializeRequests();
    this.loadContacts();
    this.initializeSearch();
  }

  onSearchInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value.trim();

    this.searchText.set(value);
    this.searchInput$.next(value);
  }

  previousPage(): void {
    if (this.previousPageDisabled()) return;

    this.currentPage.update((page) => page - 1);
    this.loadContacts();
  }

  nextPage(): void {
    if (this.nextPageDisabled()) return;

    this.currentPage.update((page) => page + 1);
    this.loadContacts();
  }

  changePageSize(event: Event): void {
    if (this.loading() || this.searchText()) return;

    const select = event.target as HTMLSelectElement;
    const newSize = Number(select.value);

    if (![10, 25, 50, 100].includes(newSize)) return;

    this.pageSize.set(newSize);
    this.currentPage.set(0);
    this.loadContacts();
  }

  sortBy(column: string): void {
    if (this.loading() || this.searchText()) return;

    if (this.sortColumn() === column) {
      this.sortDirection.update((direction) => (direction === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      this.sortColumn.set(column);
      this.sortDirection.set('ASC');
    }

    this.currentPage.set(0);
    this.loadContacts();
  }

  openDeleteConfirmation(contact: ContactItem, event: MouseEvent): void {
    this.deleteTrigger = event.currentTarget as HTMLButtonElement;
    this.deleteError.set(null);
    this.contactToDelete.set(contact);
  }

  confirmDelete(): void {
    const contact = this.contactToDelete();
    if (!contact || contact.id == null || this.deleting()) return;

    this.deleting.set(true);
    this.deleteError.set(null);

    this.contactService.delete(contact.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.deleting.set(false)),
      )
      .subscribe({
        next: () => {
          this.closeDeleteDialog()
          this.loadContacts();
        },
        error: error => {
          console.error('Unable to delete contact', error);
          this.deleteError.set(this.getDeleteErrorMessage(error));
        },
      });
  }

  cancelDelete(): void {
    if (this.deleting()) return;
    this.closeDeleteDialog();
  }

  private closeDeleteDialog(): void {
    this.contactToDelete.set(null);
    setTimeout(() => {
      this.deleteTrigger?.focus();
      this.deleteTrigger = null;
    });
  }

  private initializeRequests(): void {
    this.query$
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap((query) =>
          this.fetchContacts(query).pipe(
            catchError((error) => {
              console.error('Failed to load contacts', error);

              this.error.set(
                query.searchText ? 'Unable to search contacts.' : 'Unable to load contacts.',
              );

              return of({
                contacts: [],
                totalItems: 0,
                currentPage: 0,
                totalPages: 0,
              } satisfies ContactResult);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.contacts.set(result.contacts);
        this.totalItems.set(result.totalItems);
        this.currentPage.set(result.currentPage);
        this.totalPages.set(result.totalPages);

        this.loading.set(false);
        this.searching.set(false);
      });
  }

  private loadContacts(): void {
    this.query$.next({
      searchText: this.searchText(),
      pageNumber: this.currentPage(),
      pageSize: this.pageSize(),
      orderBy: this.sortColumn(),
      orderDirection: this.sortDirection(),
    });
  }

  private initializeSearch(): void {
    this.searchInput$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef))
      .subscribe((text) => {
        this.currentPage.set(0);
        this.searching.set(!!text);
        this.loadContacts();
      });
  }

  private fetchContacts(query: ContactQuery): Observable<ContactResult> {
    if (query.searchText) {
      return this.contactService.searchContacts(query.searchText).pipe(
        map((contacts) => ({
          contacts,
          totalItems: contacts.length,
          currentPage: 0,
          totalPages: contacts.length > 0 ? 1 : 0,
        })),
      );
    }

    return this.contactService
      .getContacts({
        pageNumber: query.pageNumber,
        pageSize: query.pageSize,
        orderBy: query.orderBy,
        orderDirection: query.orderDirection,
      })
      .pipe(
        map((response: ContactsResponse) => ({
          contacts: response.data,
          totalItems: response.totalItems,
          currentPage: response.currentPage,
          totalPages: response.totalPages,
        })),
      );
  }

  private getDeleteErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return 'Unable to delete contact. Please try again.';

    const body = error.error;
    if (body && typeof body === 'object') {
      const code = (body as { code?: unknown }).code;
      if (code === 'CONTACT_CONSTRAINT_VIOLATION') return 'This contact is referenced by existing documents and cannot be deleted.';    
    }
    
    if (error.status === 404) return 'This contact no longer exists. Refresh the contact list.';

    return 'Unable to delete contact. Please try again.';
  }
}
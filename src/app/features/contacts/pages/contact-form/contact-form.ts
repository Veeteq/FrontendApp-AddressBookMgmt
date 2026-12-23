import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, viewChild, WritableSignal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { catchError, distinctUntilChanged, finalize, Observable, of, Subject, switchMap, throwError, timer } from "rxjs";
import { mapContactDraftToRequest, mapContactToDraft } from "../../../../core/api/contact-request.mapper";
import { CreateContactRequest, UpdateContactRequest } from "../../../../core/api/contact-request.model";
import { ContactService } from "../../../../core/api/contact.service";
import { PostalCodeService } from "../../../../core/api/postal-code.service";
import { ContactDraft, createContactDraft } from "../../model/contact-draft.model";
import { ContactType } from "../../model/contact-type.model";
import { ContactItem } from "../../model/contact.model";
import { extractPostalCodeErrorCode, getPostalCodeErrorMessage } from "../../model/postal-code-error.model";
import { PostalCodeResponse } from "../../model/postal-code.model";
import { HttpErrorResponse } from "@angular/common/http";

type ContactField =
  | 'companyName'
  | 'firstName'
  | 'lastName'
  | 'displayName'
  | 'country'
  | 'city';

type ValidationErrors = Partial<Record<ContactField, string>>;

@Component({
  selector: 'app-contact-form',
  imports: [
    FormsModule, 
    RouterLink
  ],
  templateUrl: './contact-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactForm implements OnInit {
  private readonly contactService = inject(ContactService);
  private readonly postalCodeService = inject(PostalCodeService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly draft = signal<ContactDraft>(createContactDraft());
  readonly tagsInput = signal('');

  readonly editingId = signal<number | null>(null);
  readonly version = signal<number | null>(null);

  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);

  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly errors = signal<ValidationErrors>({});

  //Postalcode Integration
  private readonly postalCodeChanges = new Subject<string>();
  readonly postalCodeData = signal<PostalCodeResponse | null>(null);
  readonly postalCodeLoading = signal(false);
  readonly postalCodeError = signal<string | null>(null);
  readonly activeCityIndex = signal(-1);
  readonly citySuggestionsOpen = signal(false);
  readonly activeStreetIndex = signal(-1);
  readonly streetSuggestionsOpen = signal(false);
  readonly citySuggestionsList = viewChild<ElementRef<HTMLElement>>('citySuggestionsList');
  readonly streetSuggestionsList = viewChild<ElementRef<HTMLElement>>('streetSuggestionsList');

  readonly citySuggestions = computed(() => {
    const response = this.postalCodeData();
    if (!response) return [];
    const city = this.draft().address.city.trim().toLowerCase();
    return response.cities.filter((item) => item.name.toLowerCase().includes(city));
  });

  readonly streetSuggestions = computed(() => {
    const response = this.postalCodeData();
    if (!response) return [];
    const city = this.draft().address.city.trim().toLowerCase();
    const street = this.draft().address.street.trim().toLowerCase();
    const selectedCity = response.cities.find((item) => item.name.toLowerCase() === city);
    if (!selectedCity) return [];
    return selectedCity.streets.filter((item) => item.toLowerCase().includes(street));
  });

  ngOnInit(): void {
    this.initializePostalCodeLookup();

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam === null) return; // No ID means Create mode.

    const id = Number(idParam);
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.loadError.set('Invalid contact ID.');
      return;
    }

    this.editingId.set(id);
    this.loadContact(id);
  }

  selectType(type: ContactType): void {
    if (this.editingId() !== null) return;
    this.draft.update((current) => ({
      ...current,
      type,
    }));
    this.errors.set({});
    this.submitError.set(null);
  }

  updateField<K extends keyof ContactDraft>(field: K, value: ContactDraft[K]): void {
    this.draft.update((current) => ({
      ...current,
      [field]: value,
    }));
    if (field === 'companyName' || field === 'firstName' || field === 'lastName' || field === 'displayName') {
      this.clearFieldError(field);
    }
  }

  updateAddress(field: keyof ContactDraft['address'], value: string): void {
    this.draft.update((current) => ({
      ...current,
      address: {
        ...current.address,
        [field]: value,
      },
    }));
    if (field === 'country' || field === 'city') {
      this.clearFieldError(field);
    }
  }

  addTag(): void {
    const values = this.tagsInput()
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);

    if (values.length === 0) {
      return;
    }

    this.draft.update((current) => {
      const tags = [...current.tags];

      for (const tag of values) {
        if (!tags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
          tags.push(tag);
        }
      }

      return {
        ...current,
        tags,
      };
    });

    this.tagsInput.set('');
  }

  removeTag(tag: string): void {
    this.draft.update((current) => ({
      ...current,
      tags: current.tags.filter((value) => value !== tag),
    }));
  }

  onTagKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.addTag();
    }

    if (event.key === 'Backspace' && !this.tagsInput() && this.draft().tags.length > 0) {
      this.draft.update((current) => ({
        ...current,
        tags: current.tags.slice(0, -1),
      }));
    }
  }

  submit(): void {
    if (this.submitting() || this.loading() || this.loadError()) return;

    this.submitError.set(null);

    // Commit any tag currently being typed.
    this.addTag();

    if (!this.validate()) return;

    const request = mapContactDraftToRequest(this.draft());
    const id = this.editingId();
    this.submitting.set(true);

    const operation$ = id === null ? this.createContact(request) : this.updateContact(id, request);
    operation$.pipe(finalize(() => this.submitting.set(false))).subscribe({
      next: (contact) => {
        if (contact.id != null) {
          this.router.navigate(['/contacts', contact.id]);
        } else {
          this.router.navigate(['/contacts']);
        }
      },
      error: (error) => {
        const operation = id === null ? 'create' : 'update';
        console.error(`Unable to ${operation} contact`, error);
        this.submitError.set(this.getSubmitErrorMessage(error, operation));
      },
    });
  }

  onCountryChange(country: string): void {
    this.postalCodeError.set(null);
    this.citySuggestionsOpen.set(false);
    this.streetSuggestionsOpen.set(false);
    this.updateAddress('country', country);
    this.postalCodeData.set(null);    
    if (this.isPoland(country)) {
      this.onPostalCodeChange(this.draft().address.postalCode);
    } else {
      this.postalCodeChanges.next('');
    }
  }

  onPostalCodeChange(postalCode: string): void {
    this.postalCodeError.set(null);
    this.citySuggestionsOpen.set(false);
    this.streetSuggestionsOpen.set(false);
    this.updateAddress('postalCode', postalCode);
    this.postalCodeData.set(null);
    const country = this.draft().address.country.trim();
    if (!this.isPoland(country)) {
      this.postalCodeChanges.next('');
      return;
    }

    const trimmedPostalCode = postalCode.trim();
    if (!/^\d{2}-\d{3}$/.test(trimmedPostalCode)) {
      this.postalCodeChanges.next('');
      return;
    }
    this.postalCodeChanges.next(trimmedPostalCode);
  }

  onCityChange(city: string): void {
    this.updateAddress('city', city);
    this.citySuggestionsOpen.set(true);
    this.activeCityIndex.set(-1);
  }

  selectCity(city: string): void {
    this.draft.update((current) => ({
      ...current,
      address: {
        ...current.address,
        city,
        street: '',
      },
    }));

    this.citySuggestionsOpen.set(false);
    this.streetSuggestionsOpen.set(false);
    this.activeCityIndex.set(-1);
    this.activeStreetIndex.set(-1);
  }

  onStreetChange(street: string): void {
    this.updateAddress('street', street);
    this.streetSuggestionsOpen.set(true);
    this.activeStreetIndex.set(-1);
  }

  selectStreet(street: string): void {
    this.updateAddress('street', street);
    this.streetSuggestionsOpen.set(false);
    this.activeStreetIndex.set(-1);
  }

  onSuggestionsKeydown(event: KeyboardEvent, type: 'city' | 'street'): void {
    const isCity = type === 'city';
    const openSignal = isCity ? this.citySuggestionsOpen : this.streetSuggestionsOpen;
    const activeIndexSignal = isCity ? this.activeCityIndex : this.activeStreetIndex;
    const suggestions = isCity ? this.citySuggestions().map((item) => item.name) : this.streetSuggestions();

    if (event.key === 'Tab') {
      this.handleTabKey(event, isCity, openSignal, activeIndexSignal, suggestions);
      return;
    }

    if (!openSignal() || suggestions.length === 0) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        activeIndexSignal.update((index) => (index + 1) % suggestions.length);
        requestAnimationFrame(() => this.scrollToActiveSuggestion(type));
        break;
      case 'ArrowUp':
        event.preventDefault();
        activeIndexSignal.update((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
        requestAnimationFrame(() => this.scrollToActiveSuggestion(type));
        break;
      case 'Enter':
        if (activeIndexSignal() < 0 || activeIndexSignal() >= suggestions.length) return;
        event.preventDefault();
        const selectedIndex = activeIndexSignal();
        const selectedSuggestion = suggestions[selectedIndex];
        if (isCity) {
          this.selectCity(selectedSuggestion);
        } else {
          this.selectStreet(selectedSuggestion);
        }
        activeIndexSignal.set(-1);
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        openSignal.set(false);
        activeIndexSignal.set(-1);
        break;
    }
  }

  private scrollToActiveSuggestion(field: 'city' | 'street'): void {
    const list = field === 'city' ? this.citySuggestionsList()?.nativeElement : this.streetSuggestionsList()?.nativeElement;
    const index = field === 'city' ? this.activeCityIndex() : this.activeStreetIndex();
    if (!list || index < 0) return;

    const item = list.children.item(index) as HTMLElement | null;

    item?.scrollIntoView({
      behavior: 'instant',
      block: 'nearest',
    });
  }

  private handleTabKey(event: KeyboardEvent, isCity: boolean, open: WritableSignal<boolean>, activeIndexSignal: WritableSignal<number>, suggestions: string[]): void {
    if (!event.shiftKey && open() && activeIndexSignal() >= 0) {
      const selected = suggestions[activeIndexSignal()];
      if (selected !== undefined) {
        if (isCity) {
          this.selectCity(selected);
        } else {
          this.selectStreet(selected);
        }
      }
    }
    open.set(false);
    activeIndexSignal.set(-1);
  }

  private createContact(request: CreateContactRequest): Observable<ContactItem> {
    return this.contactService.create(request);
  }

  private updateContact(id: number, request: CreateContactRequest): Observable<ContactItem> {
    const version = this.version();
    if (version === null) return throwError(() => new Error('Contact version is missing.'));
    const updateRequest: UpdateContactRequest = {
      ...request,
      version,
    };
    return this.contactService.update(id, updateRequest);
  }

  private validate(): boolean {
    const draft = this.draft();
    const errors: ValidationErrors = {};

    // Common fields
    if (draft.displayName.trim().length < 2) errors.displayName = 'Display name must contain at least 2 characters.';

    // Contact type-specific fields
    if (draft.type === 'COMPANY') {
      if (draft.companyName.trim().length < 2) errors.companyName = 'Company name must contain at least 2 characters.';
    } else {
      if (draft.firstName.trim().length < 2) errors.firstName = 'First name must contain at least 2 characters.';
      if (draft.lastName.trim().length < 2) errors.lastName = 'Last name must contain at least 2 characters.';
    }

    // Address is optional, but must be consistent when supplied.
    const address = draft.address;
    const hasAddress = Object.values(address).some((value) => value.trim().length > 0);

    if (hasAddress) {
      if (!address.country.trim()) errors.country = 'Country is required when providing an address.';
      if (!address.city.trim()) errors.city = 'City is required when providing an address.';
    }

    this.errors.set(errors);
    return Object.keys(errors).length === 0;
  }

  private loadContact(id: number): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.contactService
      .getContact(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (contact) => {
          if (contact.version == null || !Number.isSafeInteger(contact.version) || contact.version < 0) {
            console.error('Contact version is missing or invalid', contact.id);
            this.loadError.set('Unable to edit this contact because its version information is missing or invalid.');
            return;
          }
          
          this.draft.set(mapContactToDraft(contact));
          this.version.set(contact.version ?? null);
          if (contact.address?.country && this.isPoland(contact.address?.country) && contact.address?.postcode) {
            this.onPostalCodeChange(contact.address.postcode);
          }
        },
        error: (error) => {
          console.error('Unable to load contact', error);
          this.loadError.set( error.status === 404 ? 'Contact not found.' : 'Unable to load contact.',
          );
        },
      });
  }

  private initializePostalCodeLookup(): void {
    this.postalCodeChanges
      .pipe(
        distinctUntilChanged(),
        switchMap((postalCode) => {
          if (!postalCode) {
            this.postalCodeLoading.set(false);
            return of(null);
          }

          this.postalCodeLoading.set(true);

          return timer(300).pipe(
            switchMap(() =>
              this.postalCodeService.searchByPostalCode(postalCode).pipe(
                catchError((error) => {
                  const code = extractPostalCodeErrorCode(error);
                  this.postalCodeError.set(getPostalCodeErrorMessage(code));
                  return of(null);
                }),
              ),
            ),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((response) => {
        this.postalCodeData.set(response);
        this.postalCodeLoading.set(false);
      });
  }

  private getErrorCode(error: unknown): string | null {
    if (!(error instanceof HttpErrorResponse)) return null;
    
    const body = error.error;
    if (!body || typeof body !== 'object') return null;

    const code = (body as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }

  private getSubmitErrorMessage(error: unknown, operation: 'create' | 'update'): string {
    const code = this.getErrorCode(error);

    switch (code) {
      case 'CONCURRENT_MODIFICATION':
        return 'This contact was modified by another operation. Reload it before saving.';

      case 'CONTACT_NOT_FOUND':
        return 'This contact no longer exists. Return to the contact list.';

      case 'CONTACT_TYPE_CHANGE_NOT_ALLOWED':
        return 'Changing the contact type is not allowed.';

      case 'VALIDATION_FAILED':
        return 'Some fields contain invalid values. Please review the form.';

      case 'INVALID_REQUEST_BODY':
        return 'The contact data could not be processed. Please review the form.';

      default:
        return `Unable to ${operation} contact. Please try again.`;
    }
  }

  private clearFieldError(field: ContactField): void {
    this.errors.update((current) => {
      if (!current[field]) return current;
      const updated = { ...current };
      delete updated[field];
      return updated;
    });
  }

  private isPoland(country: string): boolean {
    return country.trim().toLocaleLowerCase('pl-PL') === 'polska';
  }
}
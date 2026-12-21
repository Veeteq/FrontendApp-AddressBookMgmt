import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { ContactService } from '../../../../core/api/contact.service';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ContactItem } from '../../model/contact.model';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-contact-detail',
  imports: [
    RouterLink
  ],
  templateUrl: './contact-detail.html',
})
export class ContactDetail implements OnInit {
  private readonly contactService = inject(ContactService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly contact = signal<ContactItem | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));    

    if (!Number.isSafeInteger(id) || id <= 0) {
      this.loading.set(false);
      this.error.set('Invalid contact ID.');
      return;
    }

    this.loadContact(id);
  }

  private loadContact(id: number): void {
    this.contactService.getContact(id)
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe({
      next: (contact) => {
        console.log("id: " + id);
        console.log(contact);
        this.contact.set(contact);
        this.loading.set(false);
      },
      error: (error) => {
        console.error('Unable to load contact', error);
        this.error.set(error.status === 404 ? 'Contact not found.' : 'Unable to load contact details.');
        this.loading.set(false);        
      }
    });
  }
}

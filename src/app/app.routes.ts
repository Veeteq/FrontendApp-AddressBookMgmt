import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '',             title: 'Address Book',    loadComponent: () => import('./pages/home/home').then((m) => m.Home) },
  { path: 'contacts',     title: 'Contacts',        loadComponent: () => import('./features/contacts/pages/contact-list/contact-list').then((m) => m.ContactList) },
  { path: 'contacts/:id', title: 'Contact Details', loadComponent: () => import('./features/contacts/pages/contact-detail/contact-detail').then(m => m.ContactDetail) },
  { path: '**', redirectTo: '' },
];
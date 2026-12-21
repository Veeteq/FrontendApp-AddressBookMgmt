import { HttpClient } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { PostalCodeResponse } from "../../features/contacts/model/postal-code.model";
import { ConfigService } from "../config.service";

@Injectable({
  providedIn: 'root'
})
export class PostalCodeService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  private readonly baseUrl = this.config.postalCodesApiUrl;

  searchByPostalCode(postalCode: string): Observable<PostalCodeResponse> {
    return this.http.get<PostalCodeResponse>(`${this.baseUrl}/${encodeURIComponent(postalCode)}`);
  }
}
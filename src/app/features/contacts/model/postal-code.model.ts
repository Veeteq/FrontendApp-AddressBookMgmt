export interface PostalCodeCity {
  name: string;
  streets: string[];
}

export interface PostalCodeResponse {
  postalCode: string;
  cities: PostalCodeCity[];
}
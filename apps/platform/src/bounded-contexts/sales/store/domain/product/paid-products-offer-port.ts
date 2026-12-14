export interface PaidProductsOfferPort {
  areOffered(): Promise<boolean>;
}

export class AdminUnavailableError extends Error {
  constructor() {
    super("This part of the admin area is not available");
    this.name = "AdminUnavailableError";
  }
}

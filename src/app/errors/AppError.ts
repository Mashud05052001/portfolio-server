/** An expected problem whose message is safe to show to the user. */
class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export default AppError;

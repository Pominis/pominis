/**
 * What is made while somebody watches (a picture, a voice, a changed line) comes in with the next scene and never into the one that runs:
 * there it would begin the line anew, and a viewer would be thrown back. While nothing runs it is there at once.
 */
export class Held<T> {
  private node: string | null = null;
  constructor(private shown: T, private latest: T = shown) {}
  /** Something new has been made: what is to be shown now. */
  offer(latest: T): T {
    this.latest = latest;
    if (this.node === null) this.shown = latest;
    return this.shown;
  }
  /** The scene, choice or ending the player is at; null: nothing runs. */
  at(node: string | null): T {
    if (node !== this.node) {
      this.node = node;
      this.shown = this.latest;
    }
    return this.shown;
  }
}

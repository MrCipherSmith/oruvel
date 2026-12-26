// One error boundary per panel (UI-M10, FR-UI-09): a panel that throws while drawing is
// replaced by a short localised note; the other panels and the game go on.

import { Component, type ComponentChildren } from "preact";

import { reportPanelError } from "../actions";
import { t } from "../text/runtime";
import styles from "./PanelBoundary.module.css";
import plate from "./plate.module.css";

interface Props {
  /** Name of the panel for the error report; not shown. */
  readonly panel: string;
  readonly children?: ComponentChildren;
}

interface State {
  readonly failed: boolean;
}

export class PanelBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static override getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    reportPanelError(this.props.panel, error);
  }

  private readonly retry = (): void => {
    this.setState({ failed: false });
  };

  override render(): ComponentChildren {
    if (!this.state.failed) return this.props.children;
    return (
      <div class={`${plate.plate} ${styles.fallback}`} role="alert" data-panel-failed={this.props.panel}>
        <span>{t("ui.panel.failed")}</span>
        <button type="button" class={`${plate.button} ${plate.lump} ${styles.retry}`} onClick={this.retry}>
          {t("ui.panel.retry")}
        </button>
      </div>
    );
  }
}

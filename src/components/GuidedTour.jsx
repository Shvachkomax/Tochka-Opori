import React, { useEffect, useRef, useState } from "react";
import "./GuidedTour.css";

// Shared click-through tour shell. Product-specific wrappers provide the copy,
// targets and completion rules; this component only handles safe positioning.
export default function GuidedTour({
  steps,
  step,
  targetOverride,
  instructionOverride,
  statusText,
  onNext,
  onBack,
  onSkip,
  onClose,
  nextDisabled = false,
  showBack = true,
  showSkip = true,
  classPrefix = "cabinet-tour",
  primaryClassName,
  secondaryClassName,
  containerSelector = "[data-tour-container]",
  dialogLabel = "Обучение по кабинету",
  dialogTestId = "cabinet-tour-dialog",
  nextTestId = "cabinet-tour-next",
  finalLabel = "Завершить обучение",
  reserveMobileSpace = false,
}) {
  const item = steps[step];
  const target = targetOverride || item?.target;
  const [position, setPosition] = useState(null);
  const [mobileInputActive, setMobileInputActive] = useState(false);
  const [compactStyle, setCompactStyle] = useState(null);
  const dialogRef = useRef(null);
  const compactForMobileInput = reserveMobileSpace && mobileInputActive;

  useEffect(() => {
    if (!reserveMobileSpace) return undefined;
    let focusFrame = 0;
    const editableSelector = [
      "textarea",
      "select",
      "[contenteditable='true']",
      "input:not([type='checkbox']):not([type='radio']):not([type='button']):not([type='submit']):not([type='reset']):not([type='file']):not([type='range']):not([type='color'])",
    ].join(",");
    const isMobile = () => window.matchMedia("(max-width: 650px)").matches;
    const isEditable = (element) => element instanceof HTMLElement
      && !dialogRef.current?.contains(element)
      && element.matches(editableSelector);
    const syncAfterFocus = () => {
      cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(() => {
        setMobileInputActive(isMobile() && isEditable(document.activeElement));
      });
    };
    const onFocusIn = (event) => {
      if (isMobile() && isEditable(event.target)) setMobileInputActive(true);
    };
    const onViewportResize = () => {
      if (!isMobile() || !isEditable(document.activeElement)) {
        setMobileInputActive(false);
      }
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", syncAfterFocus);
    window.visualViewport?.addEventListener("resize", onViewportResize);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", syncAfterFocus);
      window.visualViewport?.removeEventListener("resize", onViewportResize);
    };
  }, [reserveMobileSpace]);

  useEffect(() => {
    if (!item || !target || compactForMobileInput) {
      setPosition(null);
      return undefined;
    }
    let frame = 0;
    const targetElement = document.querySelector(target);
    let mobileSpacer = null;
    if (reserveMobileSpace && window.innerWidth <= 650 && targetElement?.parentNode) {
      mobileSpacer = document.createElement("div");
      mobileSpacer.setAttribute("aria-hidden", "true");
      mobileSpacer.className = `${classPrefix}-mobile-spacer`;
      mobileSpacer.style.cssText = "height:170px;pointer-events:none;flex:0 0 170px";
      targetElement.parentNode.insertBefore(mobileSpacer, targetElement);
    }
    const measure = () => {
      const el = document.querySelector(target);
      if (!el) {
        setPosition(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const panel = el.closest(containerSelector)?.getBoundingClientRect() || r;
      const visualViewport = window.visualViewport;
      const viewportWidth = visualViewport?.width || window.innerWidth;
      const viewportHeight = visualViewport?.height || window.innerHeight;
      const viewportLeft = visualViewport?.offsetLeft || 0;
      const viewportTop = visualViewport?.offsetTop || 0;
      const viewportRight = viewportLeft + viewportWidth;
      const viewportBottom = viewportTop + viewportHeight;
      const width = Math.max(1, Math.min(354, viewportWidth - 24));
      const minLeft = viewportLeft + 12;
      const maxLeft = Math.max(minLeft, viewportRight - width - 12);
      const clampLeft = (value) => Math.min(Math.max(minLeft, value), maxLeft);
      const renderedHeight = dialogRef.current?.getBoundingClientRect().height || 300;
      const naturalHeight = Math.max(renderedHeight, dialogRef.current?.scrollHeight || 0);
      const availableHeight = Math.max(160, viewportHeight - 24);
      const height = Math.min(naturalHeight, availableHeight);
      const gutter = 16;
      if (mobileSpacer) {
        const mobileMaxHeight = Math.min(
          availableHeight,
          Math.max(190, Math.min(360, Math.ceil(naturalHeight) + 18)),
        );
        const spacerHeight = Math.ceil(Math.min(naturalHeight, mobileMaxHeight) + 24);
        mobileSpacer.style.height = `${spacerHeight}px`;
        mobileSpacer.style.flexBasis = `${spacerHeight}px`;
        setPosition({
          highlight: {
            top: Math.max(0, r.top - 7),
            left: Math.max(0, r.left - 7),
            width: Math.max(1, r.width + 14),
            height: Math.max(1, r.height + 14),
          },
          popStyle: {
            position: "fixed",
            top: viewportTop + 12,
            left: clampLeft(viewportLeft + (viewportWidth - width) / 2),
            bottom: "auto",
            width,
            maxWidth: width,
            maxHeight: mobileMaxHeight,
            overflowY: naturalHeight > mobileMaxHeight ? "auto" : "visible",
            boxSizing: "border-box",
          },
          side: "top",
        });
        return;
      }
      const rightX = panel.right + gutter;
      const leftX = panel.left - width - gutter;
      const interactiveRects = [...document.querySelectorAll("button,input,select,textarea,[role=button]")]
        .filter((control) => !dialogRef.current?.contains(control))
        .map((control) => control.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight);
      const overlapArea = (candidateLeft, candidateTop) => interactiveRects.reduce((total, rect) => {
        const overlapWidth = Math.max(0, Math.min(candidateLeft + width, rect.right) - Math.max(candidateLeft, rect.left));
        const overlapHeight = Math.max(0, Math.min(candidateTop + height, rect.bottom) - Math.max(candidateTop, rect.top));
        return total + overlapWidth * overlapHeight;
      }, 0);
      const topCandidate = viewportTop + 12;
      const bottomCandidate = Math.max(viewportTop + 12, viewportBottom - height - 12);
      const clampTop = (value) => Math.min(Math.max(viewportTop + 12, value), bottomCandidate);
      const sampledTops = [];
      for (let candidate = topCandidate; candidate <= bottomCandidate; candidate += 64) sampledTops.push(candidate);
      const controlEdgeCandidates = interactiveRects.flatMap((rect) => [
        clampTop(rect.top - height - gutter),
        clampTop(rect.bottom + gutter),
      ]);
      const verticalCandidates = [...new Set([
        clampTop(r.top),
        clampTop(r.bottom - height),
        topCandidate,
        ...controlEdgeCandidates,
        ...sampledTops,
        bottomCandidate,
      ])];
      const sideOptions = [
        ...(rightX + width + 12 <= viewportRight ? [{ side: "right", left: rightX }] : []),
        ...(leftX >= viewportLeft + 12 ? [{ side: "left", left: leftX }] : []),
        { side: "top", left: Math.max(viewportLeft + 12, viewportRight - width - 12) },
      ];
      const placements = sideOptions.map((option) => {
        const top = verticalCandidates.reduce((best, candidate) =>
          overlapArea(option.left, candidate) < overlapArea(option.left, best) ? candidate : best,
        verticalCandidates[0]);
        return { ...option, top, overlap: overlapArea(option.left, top) };
      });
      const placement = placements.reduce((best, candidate) => candidate.overlap < best.overlap ? candidate : best, placements[0]);
      const side = placement.side;
      const candidateLeft = side === "right" ? rightX : side === "left" ? leftX : placement.left;
      const popStyle = {
        top: placement.top,
        left: clampLeft(candidateLeft),
        bottom: "auto",
        width,
        maxWidth: width,
        boxSizing: "border-box",
      };
      setPosition({
        highlight: {
          top: Math.max(0, r.top - 7),
          left: Math.max(0, r.left - 7),
          width: Math.max(1, r.width + 14),
          height: Math.max(1, r.height + 14),
        },
        popStyle,
        side,
      });
    };
    const el = targetElement;
    // An immediate scroll keeps measurement deterministic: smooth scrolling can
    // move the target underneath an already positioned popover between frames.
    (mobileSpacer || el)?.scrollIntoView({ behavior: "auto", block: mobileSpacer ? "start" : "center" });
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(update);
    if (observer && document.body) observer.observe(document.body, { childList: true, subtree: true });
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    if (resizeObserver && dialogRef.current) resizeObserver.observe(dialogRef.current);
    const timeout = setTimeout(update, 400);
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      observer?.disconnect();
      resizeObserver?.disconnect();
      document.removeEventListener("keydown", onKey);
      mobileSpacer?.remove();
    };
  }, [classPrefix, compactForMobileInput, containerSelector, item, onClose, reserveMobileSpace, step, target]);

  useEffect(() => {
    if (!compactForMobileInput) {
      setCompactStyle(null);
      return undefined;
    }
    let frame = 0;
    const measure = () => {
      const visualViewport = window.visualViewport;
      const viewportWidth = visualViewport?.width || window.innerWidth;
      const viewportHeight = visualViewport?.height || window.innerHeight;
      const viewportLeft = visualViewport?.offsetLeft || 0;
      const viewportTop = visualViewport?.offsetTop || 0;
      const viewportBottom = viewportTop + viewportHeight;
      const width = Math.max(1, Math.min(354, viewportWidth - 20));
      const left = viewportLeft + Math.max(10, (viewportWidth - width) / 2);
      const measuredHeight = dialogRef.current?.getBoundingClientRect().height || 48;
      const height = Math.min(Math.max(44, measuredHeight), Math.max(44, viewportHeight - 16), 56);
      const topLimit = viewportTop + 8;
      const bottomLimit = Math.max(topLimit, viewportBottom - height - 8);
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const form = active?.closest("form");
      const protectedElements = [
        active,
        ...(form ? [...form.querySelectorAll("button,[role='button'],input[type='submit'],input[type='button']")] : []),
      ].filter(Boolean);
      const protectedRects = protectedElements
        .map((element) => element.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height > 0 && rect.bottom > viewportTop && rect.top < viewportBottom);
      const clampTop = (value) => Math.min(Math.max(topLimit, value), bottomLimit);
      const candidates = [...new Set([
        topLimit,
        bottomLimit,
        ...protectedRects.flatMap((rect) => [
          clampTop(rect.top - height - 8),
          clampTop(rect.bottom + 8),
        ]),
      ])];
      const overlapArea = (top) => protectedRects.reduce((total, rect) => {
        const overlapHeight = Math.max(0, Math.min(top + height, rect.bottom) - Math.max(top, rect.top));
        const overlapWidth = Math.max(0, Math.min(left + width, rect.right) - Math.max(left, rect.left));
        return total + overlapWidth * overlapHeight;
      }, 0);
      const activeCenter = active
        ? (() => {
            const rect = active.getBoundingClientRect();
            return rect.top + rect.height / 2;
          })()
        : viewportTop + viewportHeight / 2;
      const bestTop = candidates.reduce((best, candidate) => {
        const bestOverlap = overlapArea(best);
        const candidateOverlap = overlapArea(candidate);
        if (candidateOverlap < bestOverlap) return candidate;
        if (candidateOverlap > bestOverlap) return best;
        return Math.abs(candidate + height / 2 - activeCenter) > Math.abs(best + height / 2 - activeCenter)
          ? candidate : best;
      }, candidates[0]);
      setCompactStyle({
        position: "fixed",
        top: bestTop,
        left,
        bottom: "auto",
        width,
        maxHeight: height,
        boxSizing: "border-box",
      });
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, [compactForMobileInput]);

  if (!item) return null;
  const last = step === steps.length - 1;
  return (
    <>
      {position?.highlight && !compactForMobileInput && (
        <div
          className={`${classPrefix}-spotlight`}
          aria-hidden="true"
          style={position.highlight}
        />
      )}
      <aside
        ref={dialogRef}
        className={`${classPrefix}-popover ${classPrefix}-placement-${position?.side || "top"}${compactForMobileInput ? " guided-tour-compact" : ""}`}
        role="dialog"
        aria-modal="false"
        aria-label={dialogLabel}
        style={compactForMobileInput ? compactStyle || undefined : position?.popStyle}
        data-tour-mobile-state={compactForMobileInput ? "compact" : "expanded"}
        data-testid={dialogTestId}
      >
        {compactForMobileInput ? (
          <div className="guided-tour-compact-inner" role="status" aria-live="polite">
            <span className="guided-tour-compact-copy">
              <strong>Шаг {step + 1} из {steps.length}</strong>
              <span>Подсказка свёрнута на время ввода</span>
            </span>
            <button
              type="button"
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => {
                const active = document.activeElement;
                if (active instanceof HTMLElement && !dialogRef.current?.contains(active)) active.blur();
              }}
            >
              Развернуть
            </button>
          </div>
        ) : (
          <>
            <div className={`${classPrefix}-top`}>
              <span>Экскурсия · шаг {step + 1} из {steps.length}</span>
              <button type="button" onClick={onClose} aria-label="Закрыть обучение">×</button>
            </div>
            <h3>{item.title}</h3>
            <p>{instructionOverride || item.description}</p>
            {statusText && <p className={`${classPrefix}-status`} role="status">{statusText}</p>}
            <div className={`${classPrefix}-actions`}>
              {showBack && step > 0 && (
                <button type="button" className={secondaryClassName || `${classPrefix}-secondary`} onClick={onBack}>Назад</button>
              )}
              {showSkip && !last && (
                <button type="button" className={secondaryClassName || `${classPrefix}-secondary`} onClick={onSkip}>Пропустить</button>
              )}
              <button
                type="button"
                className={primaryClassName || `${classPrefix}-primary`}
                onClick={onNext}
                disabled={nextDisabled}
                data-testid={nextTestId}
              >
                {last ? finalLabel : "Далее"}
              </button>
            </div>
          </>
        )}
      </aside>
    </>
  );
}

import {Point, Rect} from './Interfaces';

export const searchParentElement = (el: EventTarget, condition: (el: HTMLElement) => boolean, stopAt?: HTMLElement): HTMLElement | null => {
    let currentTarget: any = el;

    while (currentTarget) {
        if (currentTarget instanceof Element) {
            if (currentTarget instanceof HTMLElement && condition(currentTarget)) {
                return currentTarget;
            }
            if (stopAt && currentTarget === stopAt) {
                break;
            }
            currentTarget = currentTarget.parentElement;
        } else {
            break;
        }
    }

    return null;
};

export const getElementsFromIndexes = (elements: HTMLElement[], start: number, end: number): HTMLElement[] => {
    if (start > end) {
        [start, end] = [end, start];
    }

    return elements.slice(start, end + 1);
};

export const getActualPosition = (target: HTMLElement): Rect => {
    const position = target.getBoundingClientRect();
    return { x: position.left, y: position.top, w: position.width, h: position.height };
};

export const addMultipleClasses = (element: HTMLElement, classString: string): void => {
    const classes = classString.split(/\s+/).filter(Boolean);
    element.classList.add(...classes);
};

export const applyStyles = (element: HTMLElement, styles: Partial<CSSStyleDeclaration>): void => {
    for (const [key, value] of Object.entries(styles)) {
        if (typeof value !== 'string' && typeof value !== 'number') {
            continue;
        }

        if (key.includes('-')) {
            element.style.setProperty(key, String(value));
        } else if (key in element.style) {
            (element.style as any)[key] = String(value);
        }
    }
};

export const isInsideRoot = (element: Element, root: HTMLElement, rootAttribute: string): boolean => {
    return element.closest(`[${rootAttribute}]`) === root;
};

export const getMargins = (element: HTMLElement): Point => {
    const style = getComputedStyle(element);

    return {x: parseFloat(style.marginLeft), y: parseFloat(style.marginTop)};
};

export const copyStyles = (from: HTMLElement, to: HTMLElement, properties: string[]): void => {
    const styles = getComputedStyle(from);

    for (const property of properties) {
        to.style.setProperty(property, styles.getPropertyValue(property));
    }
};

export const cloneElementWithoutIdentifiers = (target: HTMLElement): HTMLElement => {
    const copy = target.cloneNode(true) as HTMLElement;

    for (const el of [copy, ...copy.querySelectorAll('[id], [name]')]) {
        el.removeAttribute('id');
        el.removeAttribute('name');
    }

    const targetFields = target.querySelectorAll<HTMLElement>('input, textarea, select');
    copy.querySelectorAll<HTMLElement>('input, textarea, select').forEach((field, i) => {
        const source = targetFields[i];

        if (field instanceof HTMLInputElement && source instanceof HTMLInputElement) {
            if (field.type !== 'file') {
                field.value = source.value;
            }
            field.checked = source.checked;
        } else if (field instanceof HTMLSelectElement && source instanceof HTMLSelectElement) {
            Array.from(field.options).forEach((option, j) => {
                option.selected = source.options[j]?.selected ?? false;
            });
        } else if (field instanceof HTMLTextAreaElement && source instanceof HTMLTextAreaElement) {
            field.value = source.value;
        }
    });

    return copy;
};

export const getLayoutPosition = (target: HTMLElement): Point => {
    const rect = target.getBoundingClientRect();
    const transform = getComputedStyle(target).transform;
    const matrix = transform && transform !== 'none' ? new DOMMatrix(transform) : null;

    return { x: rect.left - (matrix?.m41 ?? 0), y: rect.top - (matrix?.m42 ?? 0) };
};

export const isSameRow = (a: HTMLElement, b: HTMLElement): boolean => {
    const positionA = getLayoutPosition(a);
    const positionB = getLayoutPosition(b);

    return positionA.y < positionB.y + b.offsetHeight && positionB.y < positionA.y + a.offsetHeight;
};

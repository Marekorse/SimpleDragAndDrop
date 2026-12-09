export interface SimpleDragAndDropInterface {
    init(): void;

    destroy(): void;

    cancelDrag(): void;
}

export interface SDDOptionsInterface {
    root: string;
    animationDuration?: number;
    animation?: ListAnimation;
    draggedElementStyle?: Partial<CSSStyleDeclaration>;
    draggedElementClass?: string;
    previewElementStyle?: Partial<CSSStyleDeclaration>;
    previewElementClass?: string;
    dragThreshold?: number;
    swapThreshold?: number;
    touchDelay?: number;
    mouseDelay?: number;
    autoScrollSpeed?: number;
    autoScrollThreshold?: number;
    applyMove?: (payload: DropPayload) => void;
    onDragStart?: (item: HTMLElement) => void;
    onDragEnter?: (target: HTMLElement) => void;
    onDragOver?: (target: HTMLElement | null) => void;
    onDrop?: (payload: DropPayload) => void;
    onDragCancel?: (item: HTMLElement) => void;
    onDragEnd?: (item: HTMLElement) => void;
}

export interface DropPosition {
    list: HTMLElement;
    listId: string;
    index: number;
}

export interface DropPayload {
    item: HTMLElement;
    from: DropPosition;
    to: DropPosition & {
        parent: HTMLElement;
        before: Node | null;
    };
}

export interface PendingDragStart {
    listItem: HTMLElement;
    list: HTMLElement;
    x: number;
    y: number;
    delayTimer: number | null;
}

export interface DraggedElementPosition {
    offsetX: number;
    offsetY: number;
}

export interface Point {
    x: number;
    y: number;
}

export type SDDCallbackName = 'onDragStart' | 'onDragEnter' | 'onDragOver' | 'onDrop' | 'onDragCancel' | 'onDragEnd';

export type SDDCallbacks = Pick<SDDOptionsInterface, SDDCallbackName>;

export type SDDCallbackData<K extends SDDCallbackName> = Parameters<NonNullable<SDDCallbacks[K]>>[0];

export type SDDCallback<K extends SDDCallbackName> = (data: SDDCallbackData<K>) => void;

export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface InlineStyleValue {
    value: string;
    priority: string;
}

export type ListAnimationType = 'slide' | 'fade' | 'scale' | 'bounce' | 'rotate' | 'blur';

export interface ListAnimationContext {
    /** The element whose position changed. */
    element: HTMLElement;
    /** Position before the change (viewport coordinates). */
    from: Rect;
    /** Position after the change (viewport coordinates). */
    to: Rect;
    /** Horizontal offset from the new position to the old one (`from.x - to.x`). */
    deltaX: number;
    /** Vertical offset from the new position to the old one (`from.y - to.y`). */
    deltaY: number;
    /** Own computed `transform` of the element (`'none'` when it has none), compose it into your keyframes to keep it. */
    transform: string;
    /** The `animationDuration` option. */
    duration: number;
}

export interface ListAnimationResult {
    keyframes: Keyframe[];
    /** Overrides the default options `{duration: animationDuration, easing: 'ease'}`. */
    options?: KeyframeAnimationOptions;
}

/** Returns keyframes for the Web Animations API (`element.animate`), or `null` to skip the element. */
export type ListAnimationFunction = (context: ListAnimationContext) => Keyframe[] | ListAnimationResult | null;

export type ListAnimation = ListAnimationType | ListAnimationFunction;

export interface ElementsAnimatorInterface {
    isMoved(...el: HTMLElement[]): boolean;

    cancel(el: HTMLElement): void;

    animate(el: HTMLElement, x?: number, y?: number, after?: () => void): void;

    animateElementsMovement(elements: HTMLElement[], movement: () => void): void;
}

export type Axis = 'x' | 'y';
export type Direction = 'f' | 'b';

export type ScrollEdge = [Axis, Direction, boolean];

export interface ScrollTarget {
    axis: Axis;
    direction: Direction;
    element: Element;
}

export interface AutoScrollerInterface {
    shouldEnableAutoScroller(x: number, y: number, el?: Element | null): void;

    stopScroller(): void;
}

export interface SimpleDragAndDropInterface {
    init(): void;

    destroy(): void;

    cancelDrag(): void;
}

export interface SDDOptionsInterface {
    root: string;
    animationDuration?: number;
    animation?: ListAnimation;
    dragStartTransition?: DragTransition;
    dragEndTransition?: DragTransition;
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
    coordinates: Point | null;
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
    element: HTMLElement;
    from: Rect;
    to: Rect;
    deltaX: number;
    deltaY: number;
    transform: string;
    duration: number;
}

export interface ListAnimationResult {
    keyframes: Keyframe[];
    options?: KeyframeAnimationOptions;
}

export type ListAnimationFunction = (context: ListAnimationContext) => Keyframe[] | ListAnimationResult | null;

export type ListAnimation = ListAnimationType | ListAnimationFunction;

export interface DragTransitionContext {
    dragged: HTMLElement;
    preview: HTMLElement;
    item: HTMLElement;
    duration: number;
}

export type DragTransitionKeyframes = Keyframe[] | ListAnimationResult;

export interface DragTransitionResult {
    dragged?: DragTransitionKeyframes;
    preview?: DragTransitionKeyframes;
}

export type DragTransition = (context: DragTransitionContext) => DragTransitionResult | null | undefined;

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

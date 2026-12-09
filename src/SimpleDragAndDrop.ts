import {AutoScroller} from './AutoScroller';
import {ElementsAnimator} from './ElementsAnimator';
import {
    addMultipleClasses,
    applyStyles,
    cloneElementWithoutIdentifiers,
    copyStyles,
    getElementsFromIndexes,
    getLayoutPosition,
    getMargins,
    isInsideRoot,
    isSameRow,
    searchParentElement
} from './Helpers';

import {
    Axis,
    DraggedElementPosition,
    DragTransition,
    DropPayload,
    InlineStyleValue,
    ListAnimation,
    PendingDragStart,
    Point,
    SDDCallback,
    SDDCallbackData,
    SDDCallbackName,
    SDDCallbacks,
    SDDOptionsInterface,
    SimpleDragAndDropInterface
} from './Interfaces';

export type {
    DragTransition,
    DragTransitionContext,
    DragTransitionKeyframes,
    DragTransitionResult,
    DropPayload,
    DropPosition,
    ListAnimation,
    ListAnimationContext,
    ListAnimationFunction,
    ListAnimationResult,
    ListAnimationType,
    Point,
    Rect,
    SDDOptionsInterface
} from './Interfaces';

export {listAnimations} from './ElementsAnimator';

 export class SimpleDragAndDrop implements SimpleDragAndDropInterface {
    public readonly root: HTMLElement;
    public readonly applyMove: (payload: DropPayload) => void;
    public readonly animationDuration: number;
    public readonly animation: ListAnimation;
    public readonly dragStartTransition: DragTransition | null;
    public readonly dragEndTransition: DragTransition | null;
    public readonly draggedElementStyle: Partial<CSSStyleDeclaration> | null;
    public readonly draggedElementClass: string;
    public readonly previewElementStyle: Partial<CSSStyleDeclaration> | null;
    public readonly previewElementClass: string;
    public readonly dragThreshold: number;
    public readonly swapThreshold: number;
    public readonly touchDelay: number;
    public readonly mouseDelay: number;
    public readonly autoScrollSpeed: number;
    public readonly autoScrollThreshold: number;
    private pendingDragStart: PendingDragStart | null;
    private activePointerId: number | null;
    private draggedElement: HTMLElement | null;
    private draggedElementOriginalIndex: number | null;
    private draggedElementPosition: DraggedElementPosition;
    private sourceElement: HTMLElement | null;
    private readonly sourceElementOriginalDisplay = new WeakMap<HTMLElement, InlineStyleValue>();
    private readonly missingListIds = new Set<string>();
    private previewElement: HTMLElement | null;
    private previewElementList: HTMLElement | null;
    private previewElementOriginalList: HTMLElement | null;
    private readonly draggedElementAttribute: string;
    private readonly rootAttribute: string;
    private readonly sourceElementAttribute: string;
    private readonly previewElementAttribute: string;
    private readonly previewElementListSharedAttribute: string;
    private readonly listSharedAttribute: string;
    private readonly listAttribute: string;
    private readonly listHasActionBtnAttribute: string;
    private readonly listItemActionBtnAttribute: string;
    private readonly listDragDisabledAttribute: string;
    private readonly listDropDisabledAttribute: string;
    private readonly listItemAttribute: string;
    private readonly listIdAttribute: string;
    private readonly listFreeAttribute: string;
    private readonly autoScroller: AutoScroller;
    private readonly ignoreElementAttribute: string;
    private readonly elementsAnimator: ElementsAnimator;
    private rootListeners: AbortController | null = null;
    private documentListeners: AbortController | null = null;
    private pointerPosition: Point | null = null;
    private moveFrame: number | null = null;
    private lastPointer: Point | null = null;
    private dragDirection: Point = {x: 1, y: 1};
    private containingBlockOffset: Point = {x: 0, y: 0};
    private containingBlockDirty: boolean = false;
    private readonly directionThreshold: number = 8;
    private draggedElementSize: Point = {x: 0, y: 0};
    private draggedElementOriginalCoordinates: Point | null = null;
    private previewCoordinates: Point | null = null;
    private freeListSize: {list: HTMLElement, x: number, y: number} | null = null;
    private readonly callbacks: SDDCallbacks;

    constructor(options: SDDOptionsInterface) {
        const root = document.getElementById(options.root);

        if (!root) {
            throw new Error(`[SimpleDragAndDrop] root element with id "${options.root}" was not found.`);
        }

        this.root = root;

        this.applyMove = options.applyMove ?? this.defaultApplyMove;
        this.animationDuration = options.animationDuration ?? 150;
        this.animation = options.animation ?? 'slide';
        this.dragStartTransition = options.dragStartTransition ?? null;
        this.dragEndTransition = options.dragEndTransition ?? null;
        this.previewElementStyle = options.previewElementStyle ?? null;
        this.previewElementClass = options.previewElementClass ?? '';
        this.draggedElementStyle = options.draggedElementStyle ?? null;
        this.draggedElementClass = options.draggedElementClass ?? '';
        this.dragThreshold = options.dragThreshold ?? 5;
        this.swapThreshold = Math.min(Math.max(options.swapThreshold ?? 0.5, 0), 1);
        this.touchDelay = options.touchDelay ?? 100;
        this.mouseDelay = options.mouseDelay ?? 0;
        this.autoScrollSpeed = options.autoScrollSpeed ?? 500;
        this.autoScrollThreshold = options.autoScrollThreshold ?? 50;
        this.previewElement = null;
        this.previewElementList = null;
        this.previewElementOriginalList = null;
        this.pendingDragStart = null;
        this.activePointerId = null;
        this.draggedElement = null;
        this.draggedElementOriginalIndex = null;
        this.draggedElementPosition = {
            offsetX: 0,
            offsetY: 0
        };
        this.sourceElement = null;
        this.draggedElementAttribute = 'data-dragging';
        this.rootAttribute = 'data-sdd-root';
        this.sourceElementAttribute = 'data-drag-source';
        this.previewElementAttribute = 'data-preview';
        this.previewElementListSharedAttribute = 'data-prev-list-shared';
        this.listSharedAttribute = 'data-list-shared';
        this.listAttribute = 'data-list';
        this.listHasActionBtnAttribute = 'data-list-has-action-btn';
        this.listDragDisabledAttribute = 'data-list-drag-disabled';
        this.listDropDisabledAttribute = 'data-list-drop-disabled';
        this.listItemAttribute = 'data-list-item';
        this.listIdAttribute = 'data-list-id';
        this.listFreeAttribute = 'data-list-free';
        this.listItemActionBtnAttribute = 'data-list-item-action-btn';
        this.autoScroller = new AutoScroller(this.autoScrollSpeed, this.autoScrollThreshold);
        this.ignoreElementAttribute = 'data-el-ignore';
        this.elementsAnimator = new ElementsAnimator(this.animationDuration, this.animation, this.ignoreElementAttribute);
        this.callbacks = {
            onDragStart: options.onDragStart,
            onDragEnter: options.onDragEnter,
            onDragOver: options.onDragOver,
            onDrop: options.onDrop,
            onDragCancel: options.onDragCancel,
            onDragEnd: options.onDragEnd
        };

        this.init();
    }

    init = (): void => {
        this.rootListeners = new AbortController();
        this.root.setAttribute(this.rootAttribute, '');
        this.root.addEventListener('pointerdown', this.handlePointerDown, {signal: this.rootListeners.signal});
    };

    private addDocumentListeners = (): void => {
        this.documentListeners?.abort();
        this.documentListeners = new AbortController();
        const signal = this.documentListeners.signal;

        document.addEventListener('pointermove', this.handlePointerMove, {passive: false, signal});
        document.addEventListener('pointerup', this.handlePointerEnd, {signal});

        document.addEventListener('pointercancel', (e: PointerEvent) => {
            if (e.pointerId === this.activePointerId) {
                this.cancelDrag();
            }
        }, {signal});

        document.addEventListener('keydown', (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                this.cancelDrag();
            }
        }, {signal});

        document.addEventListener('touchmove', (e: TouchEvent) => {
            if (this.draggedElement || this.pendingDragStart?.delayTimer === null) {
                e.preventDefault();
            }
        }, {passive: false, signal});

        document.addEventListener('dragstart', (e: DragEvent) => e.preventDefault(), {signal});

        document.addEventListener('selectstart', (e: Event) => {
            if (this.draggedElement) {
                e.preventDefault();
            }
        }, {signal});

        document.addEventListener('contextmenu', (e: MouseEvent) => e.preventDefault(), {signal});

        document.addEventListener('scroll', () => {
            if (this.draggedElement && this.pointerPosition) {
                this.containingBlockDirty = true;
                this.scheduleMove(this.pointerPosition.x, this.pointerPosition.y);
            }
        }, {capture: true, passive: true, signal});
    };

     private runCallback = <K extends SDDCallbackName>(name: K, data: SDDCallbackData<K>): void => {
         const callback = this.callbacks[name] as SDDCallback<K> | undefined;

         if (callback){
             callback(data);
         }
     };

    private removeDocumentListeners = (): void => {
        this.documentListeners?.abort();
        this.documentListeners = null;
    };

    private cancelPendingDrag = (): void => {
        if (this.pendingDragStart?.delayTimer) {
            clearTimeout(this.pendingDragStart.delayTimer);
        }

        if (this.moveFrame !== null) {
            cancelAnimationFrame(this.moveFrame);
        }

        this.moveFrame = null;
        this.pointerPosition = null;
        this.pendingDragStart = null;
        this.activePointerId = null;
        this.removeDocumentListeners();
    };

    cancelDrag = (): void => {
        this.cancelPendingDrag();
        this.autoScroller.stopScroller();

        const {draggedElement, previewElement, sourceElement} = this;

        if (!draggedElement || !previewElement || !sourceElement) {
            return;
        }

        this.elementsAnimator.cancel(draggedElement);
        this.elementsAnimator.cancel(previewElement);

        draggedElement.remove();
        previewElement.remove();
        this.showSourceElement(sourceElement);
        this.resetDraggingState();

        this.runCallback('onDragCancel', sourceElement);
        this.runCallback('onDragEnd', sourceElement);
    };

    destroy = (): void => {
        this.root.removeAttribute(this.rootAttribute);
        this.rootListeners?.abort();
        this.rootListeners = null;
        this.cancelDrag();
    };

    private readonly handlePointerDown = (event: PointerEvent): void => {
        const target = event.target;

        if (event.button === 0 && !this.draggedElement && !this.pendingDragStart && target instanceof Element) {
            const listItem: HTMLElement | null = searchParentElement(
                target,
                (el) => el.hasAttribute(this.listItemAttribute) && el.hasAttribute(this.listIdAttribute)
            );

            if (!listItem || !isInsideRoot(listItem, this.root, this.rootAttribute)) {
                return;
            }

            const list: HTMLElement | null = this.searchListOfItem(listItem);

            if (list) {
                const actionBtnElement = list.hasAttribute(this.listHasActionBtnAttribute)
                    ? searchParentElement(target, (el) => el.hasAttribute(this.listItemActionBtnAttribute), listItem)
                    : null;

                if (!this.elementsAnimator.isMoved(listItem) && !list.hasAttribute(this.listDragDisabledAttribute) && listItem.parentElement && (!list.hasAttribute(this.listHasActionBtnAttribute) || actionBtnElement)) {
                    const pendingDragStart: PendingDragStart = {
                        listItem: listItem,
                        list: list,
                        x: event.clientX,
                        y: event.clientY,
                        delayTimer: null
                    };

                    const delay = event.pointerType === 'touch' ? this.touchDelay : this.mouseDelay;

                    if (delay > 0) {
                        pendingDragStart.delayTimer = window.setTimeout(() => {
                            pendingDragStart.delayTimer = null;
                        }, delay);
                    }

                    this.pendingDragStart = pendingDragStart;
                    this.activePointerId = event.pointerId;
                    this.addDocumentListeners();
                }
            }
        }
    };

    private readonly handlePointerMove = (event: PointerEvent): void => {
        if (event.pointerId !== this.activePointerId) {
            return;
        }

        this.pointerPosition = {x: event.clientX, y: event.clientY};
        this.scheduleMove(event.clientX, event.clientY);
    };

    private scheduleMove = (x: number, y: number): void => {
        if (this.moveFrame !== null) {
            cancelAnimationFrame(this.moveFrame);
        }

        this.moveFrame = requestAnimationFrame(() => {
            this.moveFrame = null;
            this.processMove(x, y);
        });
    };

    private processMove = (x: number, y: number): void => {
        if (!this.pendingDragStart && !this.draggedElement) {
            return;
        }

        const pendingDragStart = this.pendingDragStart;

        if (pendingDragStart) {
            const distance = Math.hypot(x - pendingDragStart.x, y - pendingDragStart.y);

            if (distance < this.dragThreshold) {
                return;
            }

            const {listItem, list} = pendingDragStart;

            if (pendingDragStart.delayTimer !== null || !listItem.parentElement) {
                this.cancelPendingDrag();
                return;
            }

            this.pendingDragStart = null;

            this.previewElement = this.createPreviewElement(list, listItem);
            this.draggedElement = this.createDraggedElement(list, listItem, pendingDragStart.x, pendingDragStart.y);

            if (this.isFreeList(list)) {
                this.draggedElementOriginalCoordinates = this.getItemCoordinates(list, listItem);
                this.setPreviewCoordinates(this.previewElement, this.draggedElementOriginalCoordinates);
            }

            listItem.parentElement.insertBefore(this.previewElement, listItem);

            this.sourceElement = listItem;
            this.hideSourceElement(listItem);

            listItem.after(this.draggedElement);
            this.runDragTransition(this.dragStartTransition, this.draggedElement, this.previewElement, listItem);
            this.containingBlockDirty = true;
            this.lastPointer = {x: pendingDragStart.x, y: pendingDragStart.y};
            this.runCallback('onDragStart', listItem);
        }

        const target = document.elementFromPoint(x, y);
        const draggedElement = this.draggedElement as HTMLElement;
        const previewElement = this.previewElement as HTMLElement;

        if (target && draggedElement && previewElement) {
            if (this.containingBlockDirty) {
                this.updateContainingBlockOffset(draggedElement);
            }

            this.updateDraggedElementPosition(draggedElement, x, y);

            if (this.lastPointer) {
                this.updateDragDirection('x', x, this.lastPointer);
                this.updateDragDirection('y', y, this.lastPointer);
            }

            const foundItem = searchParentElement(
                target,
                (el) =>
                    (el.hasAttribute(this.listItemAttribute) && el.hasAttribute(this.listIdAttribute))
                    || el.hasAttribute(this.listAttribute)
                    || el.hasAttribute(this.previewElementAttribute)
            );

            const ownItem = foundItem && isInsideRoot(foundItem, this.root, this.rootAttribute) ? foundItem : null;
            const list = ownItem ? this.searchListOfTarget(ownItem) : null;
            const item = list ? ownItem : null;

            if (list) {
                const sharedGroup = previewElement.getAttribute(this.previewElementListSharedAttribute);
                const isShared = sharedGroup !== null
                    ? sharedGroup === list.getAttribute(this.listSharedAttribute)
                    : list === this.previewElementOriginalList;

                if (isShared && !list.hasAttribute(this.listDropDisabledAttribute) && this.isFreeList(list)) {
                    this.movePreviewInFreeList(previewElement, list, x, y);
                } else if (isShared && !list.hasAttribute(this.listDropDisabledAttribute)) {
                    const listItems = this.searchListItems(list);
                    const otherItems = listItems.filter((el) => el !== previewElement);
                    const index = this.getDropIndex(item, listItems, otherItems, previewElement, draggedElement);
                    const currentIndex = list === this.previewElementList ? listItems.indexOf(previewElement) : -1;

                    if (index !== null && index !== currentIndex) {
                        this.movePreviewElement(previewElement, list, otherItems, index);
                        this.runCallback('onDragEnter', list);
                    }
                }
            }

            this.runCallback('onDragOver', item);
            this.autoScroller.shouldEnableAutoScroller(x, y, target);
        }
    };

    private updateDragDirection = (axis: Axis, position: number, lastPointer: Point): void => {
        const delta = position - lastPointer[axis];

        if (delta !== 0 && (Math.sign(delta) === this.dragDirection[axis] || Math.abs(delta) >= this.directionThreshold)) {
            this.dragDirection[axis] = Math.sign(delta);
            lastPointer[axis] = position;
        }
    };

    private getDropIndex = (target: HTMLElement | null, listItems: HTMLElement[], otherItems: HTMLElement[], previewElement: HTMLElement, draggedElement: HTMLElement): number | null => {
        if (otherItems.length === 0) {
            return 0;
        }

        if (!target || !otherItems.includes(target)) {
            return null;
        }

        const targetIndex = otherItems.indexOf(target);
        const previewIndex = listItems.indexOf(previewElement);

        if (previewIndex === -1) {
            return targetIndex;
        }

        const forward = listItems.indexOf(target) > previewIndex;
        const targetPosition = getLayoutPosition(target);
        const axis: Axis = isSameRow(target, previewElement) ? 'x' : 'y';
        const direction = axis === 'x' ? this.dragDirection.x : this.dragDirection.y;
        const ratio = forward ? this.swapThreshold : 1 - this.swapThreshold;
        const point = axis === 'x' ? targetPosition.x + target.offsetWidth * ratio : targetPosition.y + target.offsetHeight * ratio;
        const rect = draggedElement.getBoundingClientRect();

        if (forward) {
            return direction > 0 && (axis === 'x' ? rect.right : rect.bottom) > point ? targetIndex + 1 : null;
        }

        return direction < 0 && (axis === 'x' ? rect.left : rect.top) < point ? targetIndex : null;
    };

    private isFreeList = (list: HTMLElement): boolean => list.hasAttribute(this.listFreeAttribute);

    private toFreeListPoint = (list: HTMLElement, x: number, y: number): Point => {
        const rect = list.getBoundingClientRect();

        return {
            x: x - rect.left - list.clientLeft + list.scrollLeft,
            y: y - rect.top - list.clientTop + list.scrollTop
        };
    };

    private getItemCoordinates = (list: HTMLElement, item: HTMLElement): Point => {
        const style = getComputedStyle(item);
        const left = parseFloat(style.left);
        const top = parseFloat(style.top);

        if (style.position === 'absolute' && Number.isFinite(left) && Number.isFinite(top)) {
            return {x: left, y: top};
        }

        const rect = item.getBoundingClientRect();
        const point = this.toFreeListPoint(list, rect.left - parseFloat(style.marginLeft), rect.top - parseFloat(style.marginTop));

        return {x: Math.round(point.x), y: Math.round(point.y)};
    };

    private getFreeCoordinates = (list: HTMLElement, x: number, y: number): Point => {
        const raw = this.toFreeListPoint(list, x - this.draggedElementPosition.offsetX, y - this.draggedElementPosition.offsetY);

        if (this.freeListSize?.list !== list) {
            this.freeListSize = {list, x: list.scrollWidth, y: list.scrollHeight};
        }

        const step = parseFloat(list.getAttribute(this.listFreeAttribute) ?? '');
        const size = this.freeListSize;
        const fit = (value: number, max: number): number => {
            if (step > 0) {
                value = Math.round(value / step) * step;
                max = Math.floor(max / step) * step;
            }

            return Math.round(Math.min(Math.max(value, 0), Math.max(max, 0)));
        };

        return {
            x: fit(raw.x, size.x - this.draggedElementSize.x),
            y: fit(raw.y, size.y - this.draggedElementSize.y)
        };
    };

    private setPreviewCoordinates = (previewElement: HTMLElement, coordinates: Point | null): void => {
        this.previewCoordinates = coordinates;

        if (coordinates) {
            previewElement.style.position = 'absolute';
            previewElement.style.left = `${coordinates.x}px`;
            previewElement.style.top = `${coordinates.y}px`;
        } else {
            previewElement.style.removeProperty('position');
            previewElement.style.removeProperty('left');
            previewElement.style.removeProperty('top');
        }
    };

    private movePreviewInFreeList = (previewElement: HTMLElement, list: HTMLElement, x: number, y: number): void => {
        const listItems = this.searchListItems(list);
        const otherItems = listItems.filter((el) => el !== previewElement);
        const coordinates = this.getFreeCoordinates(list, x, y);
        const entering = list !== this.previewElementList;

        if (entering || listItems[listItems.length - 1] !== previewElement) {
            this.movePreviewElement(previewElement, list, otherItems, otherItems.length, coordinates);

            if (entering) {
                this.runCallback('onDragEnter', list);
            }
        } else if (coordinates.x !== this.previewCoordinates?.x || coordinates.y !== this.previewCoordinates?.y) {
            this.setPreviewCoordinates(previewElement, coordinates);
        }
    };

    private movePreviewElement = (previewElement: HTMLElement, list: HTMLElement, otherItems: HTMLElement[], index: number, coordinates: Point | null = null): void => {
        const previewElementList = this.previewElementList as HTMLElement;
        const previewElementListItems = this.searchListItems(previewElementList);
        const previewElementIndex = previewElementListItems.indexOf(previewElement);
        const elementsForAnimation = list === previewElementList
            ? getElementsFromIndexes(previewElementListItems, previewElementIndex, index)
            : getElementsFromIndexes(previewElementListItems, previewElementIndex, previewElementListItems.length - 1).concat(otherItems.slice(index));
        const reference: HTMLElement | undefined = otherItems[index];
        const lastItem: HTMLElement | undefined = otherItems[otherItems.length - 1];

        this.elementsAnimator.animateElementsMovement(elementsForAnimation, () => {
            if (reference) {
                reference.before(previewElement);
            } else if (lastItem) {
                lastItem.after(previewElement);
            } else {
                list.prepend(previewElement);
            }

            this.setPreviewCoordinates(previewElement, coordinates);
        });

        previewElement.setAttribute(this.listIdAttribute, String(list.getAttribute(this.listAttribute)));
        this.previewElementList = list;
    };

    private readonly handlePointerEnd = (event: PointerEvent): void => {
        if (event.pointerId !== this.activePointerId) {
            return;
        }

        this.processMove(event.clientX, event.clientY);
        this.cancelPendingDrag();
        this.autoScroller.stopScroller();

        const draggedElement = this.draggedElement as HTMLElement;
        const sourceElement = this.sourceElement as HTMLElement;
        const previewElement = this.previewElement as HTMLElement;
        const previewElementList = this.previewElementList as HTMLElement;
        const previewElementOriginalList = this.previewElementOriginalList as HTMLElement;
        const draggedElementOriginalIndex = this.draggedElementOriginalIndex as number;
        const coordinates = {from: this.draggedElementOriginalCoordinates, to: this.previewCoordinates};

        if (draggedElement && sourceElement && previewElement) {
            this.elementsAnimator.cancel(previewElement);

            const finish = (): void => {
                this.finishDrop(previewElement, draggedElement, sourceElement, previewElementList, previewElementOriginalList, draggedElementOriginalIndex, coordinates);
            };

            const position = getLayoutPosition(previewElement);
            const margins = getMargins(previewElement);
            const offset = this.containingBlockOffset;
            const transitions = this.runDragTransition(this.dragEndTransition, draggedElement, previewElement, sourceElement);

            const finishAfterTransitions = (): void => {
                if (transitions.length === 0) {
                    finish();
                    return;
                }

                Promise.allSettled(transitions.map((animation) => animation.finished)).then(() => {
                    if (this.draggedElement === draggedElement) {
                        finish();
                    }
                });
            };

            if (this.animationDuration !== 0) {
                this.elementsAnimator.animate(draggedElement, position.x - margins.x - offset.x, position.y - margins.y - offset.y, finishAfterTransitions);
            } else {
                finishAfterTransitions();
            }
        }
    };

    private runDragTransition = (transition: DragTransition | null, dragged: HTMLElement, preview: HTMLElement, item: HTMLElement): Animation[] => {
        if (!transition) {
            return [];
        }

        const animations: Animation[] = [];

        try {
            const result = transition({dragged, preview, item, duration: this.animationDuration});

            for (const [element, frames] of [[dragged, result?.dragged], [preview, result?.preview]] as const) {
                if (!frames) {
                    continue;
                }

                const keyframes = Array.isArray(frames) ? frames : frames.keyframes;
                const options = Array.isArray(frames) ? undefined : frames.options;

                animations.push(element.animate(keyframes, {
                    duration: this.animationDuration,
                    easing: 'ease',
                    fill: 'forwards',
                    ...options
                }));
            }
        } catch (error) {
            console.error('[SimpleDragAndDrop] drag transition failed.', error);
        }

        return animations;
    };

    private hideSourceElement = (sourceElement: HTMLElement): void => {
        this.sourceElementOriginalDisplay.set(sourceElement, {
            value: sourceElement.style.getPropertyValue('display'),
            priority: sourceElement.style.getPropertyPriority('display')
        });

        sourceElement.setAttribute(this.sourceElementAttribute, '');
        sourceElement.style.setProperty('display', 'none', 'important');
    };

    private showSourceElement = (sourceElement: HTMLElement): void => {
        const originalDisplay = this.sourceElementOriginalDisplay.get(sourceElement);

        sourceElement.removeAttribute(this.sourceElementAttribute);

        sourceElement.style.setProperty('display', originalDisplay?.value ?? '', originalDisplay?.priority ?? '');
        this.sourceElementOriginalDisplay.delete(sourceElement);
    };

    private finishDrop = (
        previewElement: HTMLElement,
        draggedElement: HTMLElement,
        sourceElement: HTMLElement,
        previewElementList: HTMLElement,
        previewElementOriginalList: HTMLElement,
        draggedElementOriginalIndex: number,
        coordinates: {from: Point | null, to: Point | null}
    ): DropPayload => {
        const toIndex = this.searchListItems(previewElementList).indexOf(previewElement);
        const parent = previewElement.parentElement as HTMLElement;
        let before = previewElement.nextSibling;

        while (before === sourceElement || before === draggedElement) {
            before = before.nextSibling;
        }

        const payload: DropPayload = {
            item: sourceElement,
            from: {
                list: previewElementOriginalList,
                listId: String(previewElementOriginalList.getAttribute(this.listAttribute)),
                index: draggedElementOriginalIndex,
                coordinates: coordinates.from
            },
            to: {
                list: previewElementList,
                listId: String(previewElementList.getAttribute(this.listAttribute)),
                index: toIndex,
                coordinates: coordinates.to,
                parent: parent,
                before: before
            }
        };

        sourceElement.setAttribute(this.listIdAttribute, payload.to.listId);

        draggedElement.remove();
        previewElement.remove();
        this.showSourceElement(sourceElement);
        this.resetDraggingState();

        const moved = payload.from.coordinates?.x !== payload.to.coordinates?.x || payload.from.coordinates?.y !== payload.to.coordinates?.y;

        if (payload.from.listId !== payload.to.listId || payload.from.index !== payload.to.index || moved) {
            try {
                this.applyMove(payload);
            } catch (error) {
                reportError(error);
            }
        }

        this.runCallback('onDrop', payload);
        this.runCallback('onDragEnd', sourceElement);

        return payload;
    };

    private defaultApplyMove = (payload: DropPayload): void => {
        const {item, from, to} = payload;

        to.parent.insertBefore(item, to.before);

        if (to.coordinates) {
            item.style.position = 'absolute';
            item.style.left = `${to.coordinates.x}px`;
            item.style.top = `${to.coordinates.y}px`;
        } else if (from.coordinates) {
            item.style.removeProperty('position');
            item.style.removeProperty('left');
            item.style.removeProperty('top');
        }
    };

    private createDraggedElement = (list: HTMLElement, target: HTMLElement, x: number, y: number): HTMLElement => {
        window.getSelection()?.removeAllRanges();

        const draggedElement = cloneElementWithoutIdentifiers(target);
        const margins = getMargins(target);
        const listStyleType = getComputedStyle(target).getPropertyValue('list-style-type');

        draggedElement.removeAttribute(this.listItemAttribute);

        const targetRect = target.getBoundingClientRect();
        Object.assign(this.draggedElementPosition, {
            offsetX: x - targetRect.x + margins.x,
            offsetY: y - targetRect.y + margins.y
        });

        const listItems = this.searchListItems(list);
        this.draggedElementOriginalIndex = listItems.indexOf(target);

        draggedElement.setAttribute(this.draggedElementAttribute, '');
        draggedElement.setAttribute(this.ignoreElementAttribute, '');

        const rect: DOMRect = targetRect;
        const style = getComputedStyle(target);
        this.draggedElementSize = {
            x: rect.width + parseFloat(style.marginLeft) + parseFloat(style.marginRight),
            y: rect.height + parseFloat(style.marginTop) + parseFloat(style.marginBottom)
        };

        draggedElement.style.setProperty('box-sizing', 'border-box', 'important');
        draggedElement.style.setProperty('width', `${rect.width}px`, 'important');
        draggedElement.style.setProperty('height', `${rect.height}px`, 'important');
        draggedElement.style.setProperty('z-index', '999999', 'important');

        if (listStyleType) {
            draggedElement.style.listStyleType = listStyleType;
        }

        if (this.draggedElementStyle) {
            applyStyles(draggedElement, this.draggedElementStyle);
        }

        if (this.draggedElementClass) {
            addMultipleClasses(draggedElement, this.draggedElementClass);
        }

        draggedElement.style.position = 'fixed';
        draggedElement.style.touchAction = 'none';
        draggedElement.style.pointerEvents = 'none';
        draggedElement.style.left = '0';
        draggedElement.style.top = '0';
        this.updateDraggedElementPosition(draggedElement, x, y);

        return draggedElement;
    };

    private createPreviewElement = (list: HTMLElement, referenceElement: HTMLElement): HTMLElement => {
        const el = document.createElement('div');
        el.className = referenceElement.className;

        const listId = String(referenceElement.getAttribute(this.listIdAttribute));
        const shared = list.getAttribute(this.listSharedAttribute);

        el.setAttribute(this.listIdAttribute, listId);

        if (shared !== null) {
            el.setAttribute(this.previewElementListSharedAttribute, shared);
        }

        el.setAttribute(this.previewElementAttribute, '');

        this.previewElementList = list;
        this.previewElementOriginalList = list;

        copyStyles(referenceElement, el, [
            'width',
            'height',
            'min-width',
            'min-height',
            'max-width',
            'max-height',
            'padding-top',
            'padding-right',
            'padding-bottom',
            'padding-left',
            'margin-top',
            'margin-right',
            'margin-bottom',
            'margin-left',
            'box-sizing'
        ]);

        if (this.previewElementClass) {
            addMultipleClasses(el, this.previewElementClass);
        }

        if (this.previewElementStyle) {
            applyStyles(el, this.previewElementStyle);
        }

        return el;
    };

    private resetDraggingState = (): void => {
        this.draggedElement?.removeAttribute(this.draggedElementAttribute);
        this.draggedElement?.removeAttribute(this.ignoreElementAttribute);
        this.draggedElement = null;
        this.sourceElement = null;
        this.draggedElementOriginalIndex = null;

        this.lastPointer = null;
        this.dragDirection = {x: 1, y: 1};

        this.previewElement = null;
        this.previewElementList = null;
        this.previewElementOriginalList = null;

        this.draggedElementPosition = {
            offsetX: 0,
            offsetY: 0
        };

        this.containingBlockOffset = {x: 0, y: 0};
        this.containingBlockDirty = false;

        this.draggedElementSize = {x: 0, y: 0};
        this.draggedElementOriginalCoordinates = null;
        this.previewCoordinates = null;
        this.freeListSize = null;
    };

    private updateContainingBlockOffset = (draggedElement: HTMLElement): void => {
        draggedElement.style.translate = 'none';

        const rect = draggedElement.getBoundingClientRect();
        const margins = getMargins(draggedElement);
        const left = rect.left + rect.width / 2 - draggedElement.offsetWidth / 2;
        const top = rect.top + rect.height / 2 - draggedElement.offsetHeight / 2;

        this.containingBlockOffset = {x: left - margins.x, y: top - margins.y};
        this.containingBlockDirty = false;
    };

    private updateDraggedElementPosition = (draggedElement: HTMLElement, x: number, y: number): void => {
        const {offsetX, offsetY} = this.draggedElementPosition;
        const offset = this.containingBlockOffset;

        draggedElement.style.translate = `${x - offsetX - offset.x}px ${y - offsetY - offset.y}px`;
    };

    private searchList = (listId: string): HTMLElement | null => {
        const selector = `[${this.listAttribute}="${CSS.escape(listId)}"]`;

        if (this.root.matches(selector)) {
            return this.root;
        }

        return this.root.querySelector<HTMLElement>(selector);
    };

    private searchListOfItem = (listItem: HTMLElement): HTMLElement | null => {
        const listId = String(listItem.getAttribute(this.listIdAttribute));

        return listItem.closest<HTMLElement>(`[${this.listAttribute}="${CSS.escape(listId)}"]`) ?? this.searchList(listId);
    };

    private searchListOfTarget = (target: HTMLElement): HTMLElement | null => {
        if (target.hasAttribute(this.listAttribute)) {
            return target;
        }

        const list = this.searchListOfItem(target);

        if (!list) {
            const listId = String(target.getAttribute(this.listIdAttribute));

            if (!this.missingListIds.has(listId)) {
                this.missingListIds.add(listId);
                console.warn(`[SimpleDragAndDrop] list with data-list="${listId}" was not found, the item is ignored.`, target);
            }
        }

        return list;
    };

    private searchListItems = (list: HTMLElement): HTMLElement[] => {
        const listId = CSS.escape(list.getAttribute(this.listAttribute) as string);

        return Array.from(list.querySelectorAll<HTMLElement>(
            `[${this.listItemAttribute}][${this.listIdAttribute}="${listId}"]:not([${this.sourceElementAttribute}]),` +
            `[${this.previewElementAttribute}][${this.listIdAttribute}="${listId}"]`
        ));
    };
}

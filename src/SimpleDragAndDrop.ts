import {AutoScroller} from './AutoScroller';
import {ElementsAnimator} from './ElementsAnimator';
import {createEmitter} from './Emitter';
import {
    addMultipleClasses,
    applyStyles,
    getActualPosition,
    getElementsFromIndexes,
    getLayoutPosition,
    searchParentElement
} from './Helpers';

import {
    DropPayload,
    EmitterInterface,
    InlineStyleValue,
    SDDOptionsInterface,
    SimpleDragAndDropInterface
} from './Interfaces';

export type {DropPayload, DropPosition, SDDOptionsInterface} from './Interfaces';

 export class SimpleDragAndDrop implements SimpleDragAndDropInterface {
    public readonly root: HTMLElement;
    public readonly applyMove: (payload: DropPayload) => void;
    public readonly animationDuration: number;
    public readonly draggedElementStyle: Partial<CSSStyleDeclaration> | null;
    public readonly draggedElementClass: string;
    public readonly previewElementStyle: Partial<CSSStyleDeclaration> | null;
    public readonly previewElementClass: string;
    public readonly dragThreshold: number;
    public readonly touchDelay: number;
    public readonly mouseDelay: number;
    public readonly autoScrollSpeed: number;
    public readonly autoScrollThreshold: number;
    private pendingDragStart: {
        listItem: HTMLElement;
        list: HTMLElement;
        x: number;
        y: number;
        /** running touch delay, null = the item can be dragged */
        delayTimer: number | null;
    } | null;
    private activePointerId: number | null;
    private draggedElement: HTMLElement | null;
    private draggedElementOriginalIndex: number | null;
    private draggedElementPosition: {
        x: number;
        y: number;
        offsetX: number;
        offsetY: number;
        directionY: number;
    };
    private sourceElement: HTMLElement | null;
    private readonly sourceElementOriginalDisplay = new WeakMap<HTMLElement, InlineStyleValue>();
    /** list ids already reported as missing, so the warning is not repeated on every pointermove */
    private readonly missingListIds = new Set<string>();
    private previewElement: HTMLElement | null;
    private previewElementList: HTMLElement | null;
    private previewElementOriginalList: HTMLElement | null;
    private enteredTarget: HTMLElement | null;
    /**
     * Last swap of the preview over a list item (Sortable-like swap hysteresis)
     * direction: 1 = preview moved after the target, -1 = before
     * distance: how far the target moved because of the swap (the "shadow" of the preview)
     * pastHalf: the pointer already crossed the half of the target after the swap
     */
    private lastSwap: {target: HTMLElement; direction: number; distance: number; pastHalf: boolean} | null = null;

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
    private readonly autoScroller: AutoScroller;
    private readonly ignoreElementAttribute: string;
    private readonly elementsAnimator: ElementsAnimator;

    //EVENT LISTENERS - stored, so the same references can be removed
    private readonly handlePointerDown = (e: PointerEvent): void => this.onDragStart(e, e.clientX, e.clientY);
    private readonly handlePointerMove = (e: PointerEvent): void => this.onDragMove(e, e.clientX, e.clientY);
    private readonly handlePointerEnd = (e: PointerEvent): void => this.onDragEnd(e);
    //the browser took over the pointer (scroll, system gesture) - this is not a drop
    private readonly handlePointerCancel = (e: PointerEvent): void => {
        if (e.pointerId === this.activePointerId) {
            this.cancelDrag();
        }
    };
    private readonly handleKeyDown = (e: KeyboardEvent): void => {
        if (e.key === 'Escape') {
            this.cancelDrag();
        }
    };
    private readonly preventDefault = (e: Event): void => e.preventDefault();
    private readonly preventDefaultUnlessTouchDelay = (e: Event): void => {
        //during the touch delay the page can scroll, scrolling cancels the pending drag (pointercancel)
        if (this.draggedElement || this.pendingDragStart?.delayTimer === null) {
            e.preventDefault();
        }
    };
    private readonly preventDefaultWhileDragging = (e: Event): void => {
        //text selection inside a list item is allowed until the drag really starts
        if (this.draggedElement) {
            e.preventDefault();
        }
    };

    on!: EmitterInterface['on'];
    private emit!: EmitterInterface['emit'];
    private clear!: EmitterInterface['clear'];

    /**
     * Constructor
     *
     * @param options
     */
    constructor(options: SDDOptionsInterface) {
        const root = document.getElementById(options.root);

        if (!root) {
            throw new Error(`[SimpleDragAndDrop] root element with id "${options.root}" was not found.`);
        }

        this.root = root;

        //PARAMS
        this.applyMove = options.applyMove ?? this.defaultApplyMove;
        this.animationDuration = options.animationDuration ?? 150;
        this.previewElementStyle = options.previewElementStyle ?? null;
        this.previewElementClass = options.previewElementClass ?? '';
        this.draggedElementStyle = options.draggedElementStyle ?? null;
        this.draggedElementClass = options.draggedElementClass ?? '';
        this.dragThreshold = options.dragThreshold ?? 5;
        this.touchDelay = options.touchDelay ?? 200;
        this.mouseDelay = options.mouseDelay ?? 0;
        this.autoScrollSpeed = options.autoScrollSpeed ?? 500;
        this.autoScrollThreshold = options.autoScrollThreshold ?? 50;
        this.previewElement = null;
        this.previewElementList = null;
        this.previewElementOriginalList = null;

        //STATE
        this.pendingDragStart = null;
        this.activePointerId = null;
        this.draggedElement = null;
        this.draggedElementOriginalIndex = null;
        this.draggedElementPosition = {
            x: 0,
            y: 0,
            offsetX: 0,
            offsetY: 0,
            directionY: 0
        };

        this.sourceElement = null;
        this.enteredTarget = null;
        this.lastSwap = null;

        //DATA ATTRIBUTES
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
        this.listItemActionBtnAttribute = 'data-list-item-action-btn';

        //AUTO SCROLLER
        this.autoScroller = new AutoScroller(this.autoScrollSpeed, this.autoScrollThreshold);

        //ELEMENTS ANIMATOR
        this.ignoreElementAttribute = 'data-el-ignore';
        this.elementsAnimator = new ElementsAnimator(this.animationDuration, this.ignoreElementAttribute);

        //EVENTS
        Object.assign(this, createEmitter());

        this.init();
    }

    init = (): void => {
        this.root.setAttribute(this.rootAttribute, '');
        this.root.addEventListener('pointerdown', this.handlePointerDown);
    };

    /**
     * Add document listeners for the time of one drag (the pointer can leave root while dragging)
     *
     * touchmove is added on pointerdown, which comes before touchstart, so the browser knows it can block scrolling.
     */
    private addDocumentListeners = (): void => {
        document.addEventListener('pointermove', this.handlePointerMove, {passive: false});
        document.addEventListener('pointerup', this.handlePointerEnd);
        document.addEventListener('pointercancel', this.handlePointerCancel);
        document.addEventListener('keydown', this.handleKeyDown);
        document.addEventListener('touchmove', this.preventDefaultUnlessTouchDelay, {passive: false});
        document.addEventListener('dragstart', this.preventDefault);
        document.addEventListener('selectstart', this.preventDefaultWhileDragging);
        //long press on touch devices opens the context menu
        document.addEventListener('contextmenu', this.preventDefault);
    };

    /**
     * Remove document listeners added for one drag
     */
    private removeDocumentListeners = (): void => {
        document.removeEventListener('pointermove', this.handlePointerMove);
        document.removeEventListener('pointerup', this.handlePointerEnd);
        document.removeEventListener('pointercancel', this.handlePointerCancel);
        document.removeEventListener('keydown', this.handleKeyDown);
        document.removeEventListener('touchmove', this.preventDefaultUnlessTouchDelay);
        document.removeEventListener('dragstart', this.preventDefault);
        document.removeEventListener('selectstart', this.preventDefaultWhileDragging);
        document.removeEventListener('contextmenu', this.preventDefault);
    };

    /**
     * Cancel a drag that has not started yet (waiting for threshold or touch delay)
     */
    private cancelPendingDrag = (): void => {
        if (this.pendingDragStart?.delayTimer) {
            clearTimeout(this.pendingDragStart.delayTimer);
        }

        this.pendingDragStart = null;
        this.activePointerId = null;
        this.removeDocumentListeners();
    };

    /**
     * Cancel the drag without a drop - the DOM is restored to the state before dragging
     *
     * applyMove is not called, the 'dragCancel' event is emitted instead of 'drop'.
     * Works also while the copy flies to the drop position.
     */
    cancelDrag = (): void => {
        this.cancelPendingDrag();
        this.autoScroller.stopScroller();

        const {draggedElement, previewElement, sourceElement} = this;

        if (!draggedElement || !previewElement || !sourceElement) {
            return;
        }

        //the copy can be flying to the drop position - its finishDrop must not run
        const animation = draggedElement.getAttribute(this.elementsAnimator.animationAttribute);

        if (animation !== null) {
            clearTimeout(Number(animation));
        }

        draggedElement.remove();
        previewElement.remove();
        this.showSourceElement(sourceElement);
        this.resetDraggingState();

        this.emit('dragCancel', sourceElement);
    };

    /**
     * Destroy the instance (for SPA) - stops listening for drags, a running drag is cancelled
     * and all listeners added by on are removed.
     */
    destroy = (): void => {
        this.root.removeAttribute(this.rootAttribute);
        this.root.removeEventListener('pointerdown', this.handlePointerDown);
        this.cancelDrag();
        this.clear();
    };

    /**
     * Check if the element belongs to this instance - its nearest root is the root of this instance
     *
     * Elements of nested instances and of instances next to this one are not own elements.
     *
     * @param element
     */
    private isOwnElement = (element: HTMLElement): boolean => {
        return element.closest(`[${this.rootAttribute}]`) === this.root;
    };

    /**
     * Validate dragged item and Setup base attributes for dragged item
     *
     * @param event
     * @param x
     * @param y
     */
    private onDragStart = (event: PointerEvent, x: number, y: number): void => {
        const target = event.target;

        //left mouse
        if (event.button !== 0) {
            return;
        }

        if (!this.draggedElement && !this.pendingDragStart && target instanceof Element) {
            const listItem: HTMLElement | null = searchParentElement(
                target,
                (el) => el.hasAttribute(this.listItemAttribute) && el.hasAttribute(this.listIdAttribute)
            );

            //an item of a nested instance is dragged only by that instance
            if (!listItem || !this.isOwnElement(listItem)) {
                return;
            }

            const list: HTMLElement | null = this.searchListOfItem(listItem);

            if (list) {
                const actionBtnElement = list.hasAttribute(this.listHasActionBtnAttribute)
                    ? searchParentElement(target, (el) => el.hasAttribute(this.listItemActionBtnAttribute), listItem)
                    : null;

                if (!this.elementsAnimator.isMoved(listItem) && !list.hasAttribute(this.listDragDisabledAttribute) && listItem.parentElement && (!list.hasAttribute(this.listHasActionBtnAttribute) || actionBtnElement)) {
                    const pendingDragStart = {
                        listItem: listItem,
                        list: list,
                        x: x,
                        y: y,
                        delayTimer: null as number | null
                    };

                    //touch has its own delay, mouse and pen share mouseDelay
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

    /**
     * Basic Function for determining whether and where the dragged element should be placed
     *
     * @param event
     * @param x
     * @param y
     */
    private onDragMove = (event: PointerEvent, x: number, y: number): void => {

        if (!this.pendingDragStart && !this.draggedElement || event.pointerId !== this.activePointerId) {
            return;
        }

        const pendingDragStart = this.pendingDragStart;

        if (pendingDragStart) {
            const distance = Math.hypot(x - pendingDragStart.x, y - pendingDragStart.y);

            //delay is running - moving the pointer cancels the drag (on touch the page scrolls instead)
            if (pendingDragStart.delayTimer !== null) {
                if (distance >= this.dragThreshold) {
                    this.cancelPendingDrag();
                }

                return;
            }

            if (distance < this.dragThreshold) {
                return;
            }

            const {listItem, list} = pendingDragStart;

            if (!listItem.parentElement) {
                this.cancelPendingDrag();
                return;
            }

            this.pendingDragStart = null;

            this.previewElement = this.createPreviewElement(list, listItem);
            this.draggedElement = this.createDraggedElement(list, listItem, pendingDragStart.x, pendingDragStart.y);
            listItem.parentElement.insertBefore(this.previewElement, listItem);

            this.sourceElement = listItem;
            this.hideSourceElement(listItem);

            document.body.appendChild(this.draggedElement);
            this.enteredTarget = this.previewElement;
            this.emit('dragStart', listItem);
        }

        const target = document.elementFromPoint(x, y);
        const draggedElement = this.draggedElement as HTMLElement;
        const previewElement = this.previewElement as HTMLElement;

        if (target && draggedElement && previewElement) {
            event.preventDefault();
            this.updateDraggedElementPosition(draggedElement, x, y);

            const foundItem = searchParentElement(
                target,
                (el) =>
                    (el.hasAttribute(this.listItemAttribute) && el.hasAttribute(this.listIdAttribute))
                    || el.hasAttribute(this.listAttribute)
                    || el.hasAttribute(this.previewElementAttribute)
            );

            const ownItem = foundItem && this.isOwnElement(foundItem) ? foundItem : null;
            const list = ownItem ? this.searchListOfTarget(ownItem) : null;

            const item = list ? ownItem : null;

            if (item && list && item !== previewElement && !this.elementsAnimator.isMoved(item, previewElement)) {
                //SIMULATION OF DRAGENTER EVENT
                const dragEnter = previewElement !== item && this.enteredTarget !== item;

                this.enteredTarget = item;
                const sharedGroup = previewElement.getAttribute(this.previewElementListSharedAttribute);
                const isShared = sharedGroup !== null
                    ? sharedGroup === list.getAttribute(this.listSharedAttribute)
                    : list === this.previewElementOriginalList;
                const dropDisabled = list.hasAttribute(this.listDropDisabledAttribute);

                if (!dropDisabled && isShared) {
                    //DRAGENTER
                    if (dragEnter) {
                        if (item.hasAttribute(this.listAttribute)) {
                            this.placeElementToList(previewElement, y, item);
                        } else {
                            this.swapWithTarget(y, item, previewElement);
                        }

                        this.emit('dragEnter', item);
                    } else {
                        //DRAGOVER - same target as before, swap only after crossing its half
                        if (!item.hasAttribute(this.listAttribute) && this.shouldSwapOverSameTarget(y, item, previewElement)) {
                            this.swapWithTarget(y, item, previewElement);
                        }
                    }
                }
            }

            if (this.draggedElementPosition.y !== y) {
                Object.assign(this.draggedElementPosition, {
                    y: y,
                    directionY: y > this.draggedElementPosition.y ? 1 : -1
                });
            }

            this.draggedElementPosition.x = x;
            this.draggedElementPosition.y = y;

            this.emit('dragOver', item);
            this.autoScroller.shouldEnableAutoScroller(x, y, target);
        }
    };

    /**
     * End of dragging - the dragged copy flies to the preview position, then finishDrop is called
     *
     * @param event pointerup, when omitted the drag is ended regardless of the pointer
     */
    private onDragEnd = (event?: PointerEvent): void => {
        if (event && event.pointerId !== this.activePointerId) {
            return;
        }

        this.cancelPendingDrag();
        this.autoScroller.stopScroller();

        const draggedElement = this.draggedElement as HTMLElement;
        const sourceElement = this.sourceElement as HTMLElement;
        const previewElement = this.previewElement as HTMLElement;
        const previewElementList = this.previewElementList as HTMLElement;
        const previewElementOriginalList = this.previewElementOriginalList as HTMLElement;
        const draggedElementOriginalIndex = this.draggedElementOriginalIndex as number;

        if (draggedElement && sourceElement && previewElement) {
            const computedStyle = window.getComputedStyle(previewElement);

            //the dragging state is reset in finishDrop, so a new drag cannot start while the copy flies to the drop position
            if (this.animationDuration !== 0) {
                const position = getLayoutPosition(previewElement);
                const marginLeft = parseFloat(computedStyle.marginLeft);
                const marginTop = parseFloat(computedStyle.marginTop);

                this.elementsAnimator.animate(draggedElement, position.x - marginLeft, position.y - marginTop, () => {
                    this.finishDrop(previewElement, draggedElement, sourceElement, previewElementList, previewElementOriginalList, draggedElementOriginalIndex);
                });
            } else {
                this.finishDrop(previewElement, draggedElement, sourceElement, previewElementList, previewElementOriginalList, draggedElementOriginalIndex);
            }
        }
    };

    /**
     * Hide the original list item while its copy is dragged, its inline display is saved
     *
     * @param sourceElement
     */
    private hideSourceElement = (sourceElement: HTMLElement): void => {
        this.sourceElementOriginalDisplay.set(sourceElement, {
            value: sourceElement.style.getPropertyValue('display'),
            priority: sourceElement.style.getPropertyPriority('display')
        });

        sourceElement.setAttribute(this.sourceElementAttribute, '');
        sourceElement.style.setProperty('display', 'none', 'important');
    };

    /**
     * Show the original list item again with its original inline display
     *
     * @param sourceElement
     */
    private showSourceElement = (sourceElement: HTMLElement): void => {
        const originalDisplay = this.sourceElementOriginalDisplay.get(sourceElement);

        sourceElement.removeAttribute(this.sourceElementAttribute);

        //empty value removes the property, so an element without inline display stays without it
        sourceElement.style.setProperty('display', originalDisplay?.value ?? '', originalDisplay?.priority ?? '');
        this.sourceElementOriginalDisplay.delete(sourceElement);
    };

    /**
     * End of drop - called when the dragged copy reached the preview position
     *
     * Calculates the drop position, restores the DOM to the state before dragging
     * (removes the copy and the preview, shows the original), moves the original via applyMove
     * when the position changed and emits the 'drop' event.
     *
     * @param previewElement
     * @param draggedElement dragged copy
     * @param sourceElement hidden original
     * @param previewElementList list where the item was dropped
     * @param previewElementOriginalList list where the item was dragged from
     * @param draggedElementOriginalIndex
     */
    private finishDrop = (
        previewElement: HTMLElement,
        draggedElement: HTMLElement,
        sourceElement: HTMLElement,
        previewElementList: HTMLElement,
        previewElementOriginalList: HTMLElement,
        draggedElementOriginalIndex: number
    ): DropPayload => {
        //the hidden original is not counted, so this is the index of the item after the move
        const toIndex = Array.from(this.searchListItems(previewElementList) as NodeList).indexOf(previewElement);
        const parent = previewElement.parentElement as HTMLElement;
        let before = previewElement.nextSibling;

        if (before === sourceElement) {
            before = sourceElement.nextSibling;
        }

        const payload: DropPayload = {
            item: sourceElement,
            from: {
                list: previewElementOriginalList,
                listId: String(previewElementOriginalList.getAttribute(this.listAttribute)),
                index: draggedElementOriginalIndex
            },
            to: {
                list: previewElementList,
                listId: String(previewElementList.getAttribute(this.listAttribute)),
                index: toIndex,
                parent: parent,
                before: before
            }
        };

        sourceElement.setAttribute(this.listIdAttribute, payload.to.listId);

        draggedElement.remove();
        previewElement.remove();
        this.showSourceElement(sourceElement);
        this.resetDraggingState();

        //after restoring the DOM the item is in its original place, nothing to move when the position did not change
        if (payload.from.listId !== payload.to.listId || payload.from.index !== payload.to.index) {
            this.applyMove(payload);
        }

        this.emit('drop', payload);

        return payload;
    };

    /**
     * Default applyMove - inserts the dropped item in the DOM (vanilla JS)
     *
     * @param payload
     */
    private defaultApplyMove = (payload: DropPayload): void => {
        payload.to.parent.insertBefore(payload.item, payload.to.before);
    };

    /**
     * calculation of where the element should be placed in the list
     *
     * @param previewElement
     * @param y
     * @param list
     */
    private placeElementToList = (previewElement: HTMLElement, y: number, list: HTMLElement): void => {
        const listItems = Array.from(this.searchListItems(list) as NodeList) as HTMLElement[];
        const previewElementList = this.previewElementList as HTMLElement;
        const previewElementListItems = Array.from(this.searchListItems(previewElementList) as NodeList) as HTMLElement[];
        const previewElementIndex = previewElementListItems.indexOf(previewElement);
        const previewListElementsForAnimation = getElementsFromIndexes(previewElementListItems, previewElementIndex, previewElementListItems.length - 1);

        if (listItems.length === 0) {
            this.elementsAnimator.animateElementsMovement(previewListElementsForAnimation, () => {
                list.insertBefore(previewElement, null);
            });

            previewElement.setAttribute(this.listIdAttribute, String(list.getAttribute(this.listAttribute)));
            this.previewElementList = list;

            return;
        }

        const lastElementPosition = getActualPosition(listItems[listItems.length - 1]);

        if (y > lastElementPosition.y + lastElementPosition.h) {
            this.elementsAnimator.animateElementsMovement(previewListElementsForAnimation, () => {
                list.appendChild(previewElement);
            });

            previewElement.setAttribute(this.listIdAttribute, String(list.getAttribute(this.listAttribute)));
            this.previewElementList = list;

            return;
        }
    };

    /**
     * Swap the preview with the target and remember the swap for the next pointer moves over the same target
     *
     * @param y
     * @param target
     * @param previewElement
     */
    private swapWithTarget = (y: number, target: HTMLElement, previewElement: HTMLElement): void => {
        const sameParent = target.parentNode === previewElement.parentNode;
        //offsetTop ignores the FLIP transform, so it gives the final position right after the swap
        const topBefore = target.offsetTop;

        this.replaceElement(y, target, previewElement);

        const distance = Math.abs(target.offsetTop - topBefore);

        if (!sameParent || distance === 0) {
            this.lastSwap = null;
            return;
        }

        const direction = this.isPreviewBefore(target, previewElement) ? -1 : 1;

        if (this.lastSwap?.target === target) {
            //swap back over the same target - keep the state, only flip the direction
            this.lastSwap.direction = direction;
        } else {
            this.lastSwap = {target, direction, distance, pastHalf: false};
        }
    };

    /**
     * Whether the preview should be swapped while the pointer stays on the same target (DRAGOVER)
     *
     * Right after the first swap the target moves under the pointer, so the half check alone would swap back immediately.
     * Until the pointer crosses the half of the target in the swap direction, the preview is swapped back
     * only when the pointer returns to the place the preview came from (the shadow). After that the half decides.
     *
     * @param y
     * @param target
     * @param previewElement
     */
    private shouldSwapOverSameTarget = (y: number, target: HTMLElement, previewElement: HTMLElement): boolean => {
        const lastSwap = this.lastSwap;

        if (!lastSwap || lastSwap.target !== target || lastSwap.pastHalf || target.parentNode !== previewElement.parentNode) {
            return this.isPastHalfOfTarget(y, target, previewElement);
        }

        const rect = target.getBoundingClientRect();
        const centerPoint = rect.y + rect.height / 2;

        if (lastSwap.direction === 1 ? y > centerPoint : y < centerPoint) {
            lastSwap.pastHalf = true;
            return false;
        }

        //pointer back over the shadow of the preview
        return lastSwap.direction === 1
            ? y < rect.top + lastSwap.distance
            : y > rect.bottom - lastSwap.distance;
    };

    /**
     * Whether the preview is placed before the target in the DOM
     *
     * @param target
     * @param previewElement
     */
    private isPreviewBefore = (target: HTMLElement, previewElement: HTMLElement): boolean => {
        return (target.compareDocumentPosition(previewElement) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
    };

    /**
     * Whether the pointer crossed the half of the target towards the side opposite to the preview,
     * i.e. a swap would actually move the preview to the other side of the target.
     * Prevents swapping back and forth while the pointer stays on the same (long) target.
     *
     * @param y
     * @param target
     * @param previewElement
     */
    private isPastHalfOfTarget = (y: number, target: HTMLElement, previewElement: HTMLElement): boolean => {
        //preview in a different list - leave the decision to replaceElement
        if (target.parentNode !== previewElement.parentNode) {
            return true;
        }

        const rect = target.getBoundingClientRect();
        const centerPoint = rect.y + rect.height / 2;
        return this.isPreviewBefore(target, previewElement) ? y > centerPoint : y < centerPoint;
    };

    /**
     *  Placing the dragged element in the list based on direction and position
     *
     * @param y
     * @param listItem
     * @param previewElement
     */
    private replaceElement = (y: number, listItem: HTMLElement, previewElement: HTMLElement): void => {
        const listItemParentElement = listItem.parentNode as HTMLElement;
        const list = this.searchListOfItem(listItem) as HTMLElement;
        const listItems = Array.from(this.searchListItems(list) as NodeList) as HTMLElement[];
        const listItemIndex = listItems.indexOf(listItem);
        const previewElementList = this.previewElementList as HTMLElement;
        const previewElementListItems = Array.from(this.searchListItems(previewElementList) as NodeList) as HTMLElement[];
        const previewElementIndex = previewElementListItems.indexOf(previewElement);

        //ELEMENT FROM ANOTHER LIST DOES NOT REQUIRE CALCULATION
        if (previewElementList.getAttribute(this.listAttribute) !== list.getAttribute(this.listAttribute)) {
            const previewListElementsForAnimation = getElementsFromIndexes(previewElementListItems, previewElementIndex, previewElementListItems.length - 1);
            const elementsForAnimation = getElementsFromIndexes(listItems, listItemIndex, listItems.length - 1);
            const allElementsForAnimation = previewListElementsForAnimation.concat(elementsForAnimation);

            this.elementsAnimator.animateElementsMovement(allElementsForAnimation, () => {
                listItemParentElement.insertBefore(previewElement, listItem);
            });

            this.previewElementList = list;
            previewElement.setAttribute(this.listIdAttribute, String(list.getAttribute(this.listAttribute)));
            return;
        }

        //CALCULATE CENTER POINT OF ELEMENT
        const listItemRect = listItem.getBoundingClientRect();
        const listItemCenterPoint = listItemRect.y + listItemRect.height / 2;
        const elementsForAnimation = getElementsFromIndexes(listItems, previewElementIndex, listItemIndex);

        if (y > listItemCenterPoint) {
            if (listItemIndex > previewElementIndex) {
                this.elementsAnimator.animateElementsMovement(elementsForAnimation, () => {
                    listItemParentElement.insertBefore(previewElement, listItems[listItemIndex].nextElementSibling);
                });
            } else {
                this.elementsAnimator.animateElementsMovement(elementsForAnimation, () => {
                    listItemParentElement.insertBefore(previewElement, listItems[listItemIndex]);
                });
            }
        } else if (y < listItemCenterPoint) {
            if (listItemIndex < previewElementIndex) {
                this.elementsAnimator.animateElementsMovement(elementsForAnimation, () => {
                    listItemParentElement.insertBefore(previewElement, listItems[listItemIndex]);
                });
            } else if (listItemIndex >= 0 && listItemIndex < listItems.length) {
                this.elementsAnimator.animateElementsMovement(elementsForAnimation, () => {
                    listItemParentElement.insertBefore(previewElement, listItems[listItemIndex].nextElementSibling);
                });
            }
        }

        previewElement.setAttribute(this.listIdAttribute, String(list.getAttribute(this.listAttribute)));
        this.previewElementList = list;
    };

    /**
     * Create dragged element
     *
     * The dragged element is a copy of the target, all measurements are taken on the target.
     *
     * @param list
     * @param target
     * @param x
     * @param y
     */
    private createDraggedElement = (list: HTMLElement, target: HTMLElement, x: number, y: number): HTMLElement => {
        window.getSelection()?.removeAllRanges();

        const draggedElement = this.createDraggedCopy(target);
        const computedStyle = window.getComputedStyle(target);
        const marginLeft = parseFloat(computedStyle.marginLeft);
        const marginTop = parseFloat(computedStyle.marginTop);
        const listStyleType = computedStyle.getPropertyValue('list-style-type');

        //calculate offset
        const targetRect = target.getBoundingClientRect();
        Object.assign(this.draggedElementPosition, {
            x: x,
            y: y,
            offsetX: x - targetRect.x + marginLeft,
            offsetY: y - targetRect.y + marginTop
        });

        const listItems = Array.from(this.searchListItems(list) as NodeList);
        this.draggedElementOriginalIndex = listItems.indexOf(target);

        //set data attributes
        draggedElement.setAttribute(this.draggedElementAttribute, '');
        draggedElement.setAttribute(this.ignoreElementAttribute, '');

        //set style attributes
        const rect: DOMRect = targetRect;
        draggedElement.style.setProperty('box-sizing', 'border-box', 'important');
        draggedElement.style.setProperty('width', `${rect.width}px`, 'important');
        draggedElement.style.setProperty('height', `${rect.height}px`, 'important');
        draggedElement.style.setProperty('z-index', '999999', 'important');

        if (listStyleType) {
            draggedElement.style.listStyleType = listStyleType;
        }

        //apply custom styles
        if (this.draggedElementStyle) {
            applyStyles(draggedElement, this.draggedElementStyle);
        }

        //apply custom classes
        if (this.draggedElementClass) {
            addMultipleClasses(draggedElement, this.draggedElementClass);
        }

        //Required style attributes
        draggedElement.style.position = 'fixed';
        draggedElement.style.touchAction = 'none';
        draggedElement.style.pointerEvents = 'none';
        draggedElement.style.left = '0';
        draggedElement.style.top = '0';
        draggedElement.style.transform = `translate(${x - this.draggedElementPosition.offsetX}px, ${y - this.draggedElementPosition.offsetY}px)`;

        return draggedElement;
    };

    /**
     * Create a visual copy of the list item for dragging
     *
     * @param target
     */
    private createDraggedCopy = (target: HTMLElement): HTMLElement => {
        const copy = target.cloneNode(true) as HTMLElement;

        //duplicate ids would break labels, aria and css selectors,
        //a checked radio in the copy would uncheck the original radio of the same group when the copy is added to the document
        for (const el of [copy, ...copy.querySelectorAll('[id], [name]')]) {
            el.removeAttribute('id');
            el.removeAttribute('name');
        }

        //the copy must never be found as a list item
        copy.removeAttribute(this.listItemAttribute);

        //cloneNode does not copy current values of form fields
        const targetFields = target.querySelectorAll<HTMLElement>('input, textarea, select');
        copy.querySelectorAll<HTMLElement>('input, textarea, select').forEach((field, i) => {
            const source = targetFields[i];

            if (field instanceof HTMLInputElement && source instanceof HTMLInputElement) {
                //value of a file input can't be set programmatically, the copy is visual only
                if (field.type !== 'file') {
                    field.value = source.value;
                }
                field.checked = source.checked;
            } else if (field instanceof HTMLSelectElement && source instanceof HTMLSelectElement) {
                //value would copy only the first selected option of a multiple select
                Array.from(field.options).forEach((option, j) => {
                    option.selected = source.options[j]?.selected ?? false;
                });
            } else if (field instanceof HTMLTextAreaElement && source instanceof HTMLTextAreaElement) {
                field.value = source.value;
            }
        });

        return copy;
    };

    /**
     * Create placeholder element
     *
     */
    private createPreviewElement = (list: HTMLElement, referenceElement: HTMLElement): HTMLElement => {
        const el = document.createElement('div');
        el.className = referenceElement.className;

        //set data attributes
        const listId = String(referenceElement.getAttribute(this.listIdAttribute));
        const shared = list.getAttribute(this.listSharedAttribute);

        el.setAttribute(this.listIdAttribute, listId);

        if (shared !== null) {
            el.setAttribute(this.previewElementListSharedAttribute, shared);
        }

        el.setAttribute(this.previewElementAttribute, '');

        this.previewElementList = list;
        this.previewElementOriginalList = list;

        const sourceStyles = getComputedStyle(referenceElement);
        const sizeProperties = [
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
        ];

        for (const prop of sizeProperties) {
            el.style.setProperty(prop, sourceStyles.getPropertyValue(prop));
        }

        //apply custom classes
        if (this.previewElementClass) {
            addMultipleClasses(el, this.previewElementClass);
        }

        //apply custom styles
        if (this.previewElementStyle) {
            applyStyles(el, this.previewElementStyle);
        }

        return el;
    };

    /**
     * Reset Dragged item attributes
     *
     */
    private resetDraggingState = (): void => {
        this.draggedElement?.removeAttribute(this.draggedElementAttribute);
        this.draggedElement?.removeAttribute(this.ignoreElementAttribute);
        this.draggedElement = null;
        this.sourceElement = null;
        this.draggedElementOriginalIndex = null;

        this.enteredTarget = null;
        this.lastSwap = null;

        this.previewElement = null;
        this.previewElementList = null;
        this.previewElementOriginalList = null;

        this.draggedElementPosition = {
            x: 0,
            y: 0,
            offsetX: 0,
            offsetY: 0,
            directionY: 0
        };
    };

    /**
     * Update position for dragged element.
     *
     * @param draggedElement
     * @param x
     * @param y
     */
    private updateDraggedElementPosition = (draggedElement: HTMLElement, x: number, y: number): void => {
        draggedElement.style.transform = `translate(${x - this.draggedElementPosition.offsetX}px, ${y - this.draggedElementPosition.offsetY}px)`;
    };

    /**
     * Search List Element inside root
     *
     * @param listId
     */
    private searchList = (listId: string): HTMLElement | null => {
        const selector = `[${this.listAttribute}="${CSS.escape(listId)}"]`;

        if (this.root.matches(selector)) {
            return this.root;
        }

        return this.root.querySelector<HTMLElement>(selector);
    };

    /**
     * Search List Element of list item
     *
     * Searches only the item ancestors, falls back to the whole root when the item is outside its list.
     *
     * @param listItem
     */
    private searchListOfItem = (listItem: HTMLElement): HTMLElement | null => {
        const listId = String(listItem.getAttribute(this.listIdAttribute));

        return listItem.closest<HTMLElement>(`[${this.listAttribute}="${CSS.escape(listId)}"]`) ?? this.searchList(listId);
    };

    /**
     * Search List Element of a drag target - the list itself or the list of an item
     *
     * Warns once per list id when the list of an item does not exist (typo in data-list-id).
     *
     * @param target list, list item or preview element
     */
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

    /**
     * Search List items Element
     *
     * Only items belonging to the list (by list id), items of nested lists are excluded.
     * The hidden original of the dragged item is excluded as well.
     *
     * @param list
     */
    private searchListItems = (list: HTMLElement): NodeListOf<HTMLElement> | null => {
        const listId = CSS.escape(list.getAttribute(this.listAttribute) as string);

        return list.querySelectorAll(
            `[${this.listItemAttribute}][${this.listIdAttribute}="${listId}"]:not([${this.sourceElementAttribute}]),` +
            `[${this.previewElementAttribute}][${this.listIdAttribute}="${listId}"]`
        );
    };
}

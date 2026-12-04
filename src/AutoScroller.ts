import {Axis, AutoScrollerInterface, Direction, ScrollEdge, ScrollTarget} from './Interfaces';

export class AutoScroller implements AutoScrollerInterface {
    private readonly scrollToPositionThreshold: number;
    private readonly scrollSpeed: number;
    private startTime: DOMHighResTimeStamp | null;
    private scrollAnimationState: number | null;
    private actualScrollTarget: ScrollTarget | null;

    constructor(speed: number = 100, threshold: number = 50) {
        this.scrollToPositionThreshold = threshold;
        this.scrollSpeed = speed;
        this.startTime = null;
        this.scrollAnimationState = null;
        this.actualScrollTarget = null;
    }

    shouldEnableAutoScroller = (x: number, y: number, el: Element | null = document.elementFromPoint(x, y)): void => {

        if (el) {
            const target = this.getViewportScrollTarget(x, y, el) ?? this.getContainerScrollTarget(x, y, el);

            if (target) {
                this.scrollTo(target);
            } else {
                this.stopScroller();
            }
        }
    };

    private getViewportScrollTarget = (x: number, y: number, el: Element): ScrollTarget | null => {
        const vw: number = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
        const vh: number = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
        const threshold = this.scrollToPositionThreshold;
        const edges: ScrollEdge[] = [
            ['x', 'f', x > vw - threshold],
            ['x', 'b', x < threshold],
            ['y', 'b', y < threshold],
            ['y', 'f', y > vh - threshold]
        ];

        for (const [axis, direction, isNearEdge] of edges) {
            if (!isNearEdge) {
                continue;
            }

            let scrollableElement: Element | null = null;
            let currentElement: Element | null = el;

            while (currentElement) {
                if (this.isScrollable(axis, currentElement) && !this.isScrolledToEnd(axis, direction, currentElement)) {
                    scrollableElement = currentElement;
                }

                currentElement = currentElement.parentElement;
            }

            if (scrollableElement) {
                return {axis, direction, element: scrollableElement};
            }
        }

        return null;
    };

    private getContainerScrollTarget = (x: number, y: number, el: Element): ScrollTarget | null => {
        const threshold = this.scrollToPositionThreshold;
        let currentElement: Element | null = el;

        while (currentElement) {
            if (!this.isRootElement(currentElement)) {
                const rect = currentElement.getBoundingClientRect();

                const left = rect.left + currentElement.clientLeft;
                const top = rect.top + currentElement.clientTop;
                const right = left + currentElement.clientWidth;
                const bottom = top + currentElement.clientHeight;

                const edges: ScrollEdge[] = [
                    ['x', 'f', x > right - threshold && x <= right],
                    ['x', 'b', x < left + threshold && x >= left],
                    ['y', 'b', y < top + threshold && y >= top],
                    ['y', 'f', y > bottom - threshold && y <= bottom]
                ];

                for (const [axis, direction, isNearEdge] of edges) {
                    if (isNearEdge && this.isScrollable(axis, currentElement) && !this.isScrolledToEnd(axis, direction, currentElement)) {
                        return {axis, direction, element: currentElement};
                    }
                }
            }

            currentElement = currentElement.parentElement;
        }

        return null;
    };

    private scrollTo = (target: ScrollTarget): void => {
        const actual = this.actualScrollTarget;

        if (actual && actual.axis === target.axis && actual.direction === target.direction && actual.element === target.element) {
            return;
        }

        this.stopScroller();
        this.actualScrollTarget = target;
        this.startScroller(target.axis, target.direction, target.element);
    };

    private isRootElement = (element: Element): boolean => {
        return element === document.documentElement || element === document.body || element === document.scrollingElement;
    };

    private isScrollable = (axis: Axis, element: Element): boolean => {
        const hasOverflow = axis === 'x' ? element.scrollWidth > element.clientWidth : element.scrollHeight > element.clientHeight;

        if (!hasOverflow) {
            return false;
        }

        const overflow = axis === 'x' ? getComputedStyle(element).overflowX : getComputedStyle(element).overflowY;

        if (this.isRootElement(element)) {
            return overflow !== 'hidden' && overflow !== 'clip';
        }

        return overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay';
    };

    private isScrolledToEnd = (axis: Axis, direction: Direction, element: Element, tolerance = 2): boolean => {
        if (axis === 'x') {
            if (direction === 'f') {
                return Math.abs(element.scrollWidth - element.scrollLeft - element.clientWidth) <= tolerance;
            } else {
                return element.scrollLeft <= tolerance;
            }
        } else {
            if (direction === 'f') {
                return Math.abs(element.scrollHeight - element.scrollTop - element.clientHeight) <= tolerance;
            } else {
                return element.scrollTop <= tolerance;
            }
        }
    };

    private startScroller = (axis: Axis, direction: Direction, scrollableElement: Element, distance: number = 0): void => {
        if (this.scrollAnimationState === null) {
            this.scrollAnimationState = requestAnimationFrame((timestamp) => {
                if (this.isScrolledToEnd(axis, direction, scrollableElement)) {
                    this.stopScroller();
                    return;
                }

                if (!this.startTime) {
                    this.startTime = timestamp;
                }

                const timestampDiff = timestamp - this.startTime;
                this.startTime = timestamp;

                distance += (timestampDiff / 1000) * this.scrollSpeed;

                if (distance > 1) {
                    distance = direction === 'f' ? distance : -distance;

                    if (axis === 'y') {
                        scrollableElement?.scrollBy({ left: 0, top: distance, behavior: 'instant' });
                    } else if (axis === 'x') {
                        scrollableElement?.scrollBy({ left: distance, top: 0, behavior: 'instant' });
                    }

                    distance = 0;
                }

                this.scrollAnimationState = null;
                this.startScroller(axis, direction, scrollableElement, distance);
            });
        }
    };

    stopScroller = (): void => {
        if (this.scrollAnimationState) {
            cancelAnimationFrame(this.scrollAnimationState);
        }

        this.startTime = null;
        this.scrollAnimationState = null;
        this.actualScrollTarget = null;
    };
}

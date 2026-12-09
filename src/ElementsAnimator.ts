import {
    ElementsAnimatorInterface,
    ListAnimation,
    ListAnimationFunction,
    ListAnimationType,
    Rect
} from './Interfaces';
import {getActualPosition} from './Helpers';

const composeTransform = (value: string, transform: string): string => {
    return transform && transform !== 'none' ? `${value} ${transform}` : value;
};

/** Built-in animations of the items whose position changed in a list. */
export const listAnimations: Record<ListAnimationType, ListAnimationFunction> = {
    /** Items slide from the old position to the new one. */
    slide: ({deltaX, deltaY, transform}) => [
        {transform: composeTransform(`translate(${deltaX}px, ${deltaY}px)`, transform)},
        {transform: composeTransform('translate(0px, 0px)', transform)}
    ],

    /** Items jump to the new position and fade in. */
    fade: ({element}) => [
        {opacity: 0},
        {opacity: getComputedStyle(element).opacity}
    ],

    /** Items slide to the new position and shrink slightly halfway. */
    scale: ({deltaX, deltaY, transform}) => [
        {transform: composeTransform(`translate(${deltaX}px, ${deltaY}px) scale(1)`, transform)},
        {transform: composeTransform(`translate(${deltaX / 2}px, ${deltaY / 2}px) scale(0.9)`, transform), offset: 0.5},
        {transform: composeTransform('translate(0px, 0px) scale(1)', transform)}
    ],

    /** Items slide to the new position and overshoot it slightly. */
    bounce: ({deltaX, deltaY, transform}) => ({
        keyframes: [
            {transform: composeTransform(`translate(${deltaX}px, ${deltaY}px)`, transform)},
            {transform: composeTransform('translate(0px, 0px)', transform)}
        ],
        options: {easing: 'cubic-bezier(.34, 1.8, .64, 1)'}
    }),

    /** Items slide to the new position and tilt in the direction of the movement halfway. */
    rotate: ({deltaX, deltaY, transform}) => {
        const angle = Math.sign(deltaY || deltaX) * -6;

        return [
            {transform: composeTransform(`translate(${deltaX}px, ${deltaY}px) rotate(0deg)`, transform)},
            {transform: composeTransform(`translate(${deltaX / 2}px, ${deltaY / 2}px) rotate(${angle}deg)`, transform), offset: 0.5},
            {transform: composeTransform('translate(0px, 0px) rotate(0deg)', transform)}
        ];
    },

    /** Items slide to the new position blurred and semi-transparent. */
    blur: ({element, deltaX, deltaY, transform}) => [
        {transform: composeTransform(`translate(${deltaX}px, ${deltaY}px)`, transform), filter: 'blur(4px)', opacity: 0.4},
        {transform: composeTransform('translate(0px, 0px)', transform), filter: 'blur(0px)', opacity: getComputedStyle(element).opacity}
    ]
};

const resolveAnimation = (animation: ListAnimation): ListAnimationFunction => {
    if (typeof animation === 'function') {
        return animation;
    }

    if (animation in listAnimations) {
        return listAnimations[animation];
    }

    console.warn(`[SimpleDragAndDrop] unknown animation "${animation}", "slide" is used instead.`);

    return listAnimations.slide;
};

export class ElementsAnimator implements ElementsAnimatorInterface {
    private readonly animationDuration: number;
    private readonly listAnimation: ListAnimationFunction;
    private readonly ignoreAttribute: string;
    private readonly animations = new WeakMap<HTMLElement, Animation>();

    constructor(
        animationDuration: number = 150,
        animation: ListAnimation = 'slide',
        ignoreAttribute: string = 'data-el-ignore'
    ) {
        this.animationDuration = animationDuration;
        this.listAnimation = resolveAnimation(animation);
        this.ignoreAttribute = ignoreAttribute;
    }

    isMoved = (...el: HTMLElement[]): boolean => {
        return el.some((element) => this.animations.has(element));
    };

    /** Stops the running animation of the element, its `after` callback is not called. */
    cancel = (el: HTMLElement): void => {
        const animation = this.animations.get(el);

        if (animation) {
            this.animations.delete(el);
            animation.cancel();
        }
    };

    private track = (el: HTMLElement, animation: Animation, after?: () => void): void => {
        this.animations.set(el, animation);

        animation.addEventListener('finish', () => {
            if (this.animations.get(el) === animation) {
                this.animations.delete(el);
            }

            after?.();
        });
    };

    /** Moves the element from its current inline transform to `translate3d(x, y)`. */
    animate = (el: HTMLElement, x: number = 0, y: number = 0, after?: () => void): void => {
        this.cancel(el);

        const from = el.style.transform || 'none';
        const to = `translate3d(${x}px, ${y}px, 0px)`;

        if (this.animationDuration <= 0) {
            el.style.transform = to;
            after?.();
            return;
        }

        const animation = el.animate([{transform: from}, {transform: to}], {
            duration: this.animationDuration,
            easing: 'ease',
            fill: 'forwards'
        });

        this.track(el, animation, after);
    };

    private isInViewport = (position: Rect): boolean => {
        return position.x + position.w > 0 && position.x < window.innerWidth && position.y + position.h > 0 && position.y < window.innerHeight;
    };

    /** FLIP: measures the elements, runs `movement`, then animates every element whose position changed. */
    animateElementsMovement = (elements: HTMLElement[], movement: () => void): void => {
        if (this.animationDuration <= 0) {
            movement();
            return;
        }

        // Positions as they are visible now, including a running animation, so an interrupted animation continues smoothly.
        const oldPositions = elements.map((el) => getActualPosition(el));

        elements.forEach((el) => {
            if (!el.hasAttribute(this.ignoreAttribute)) {
                this.cancel(el);
            }
        });

        movement();

        const newPositions = elements.map((el) => getActualPosition(el));

        elements.forEach((el, i) => {
            const from = oldPositions[i];
            const to = newPositions[i];
            const deltaX = from.x - to.x;
            const deltaY = from.y - to.y;

            if (el.hasAttribute(this.ignoreAttribute) || (deltaX === 0 && deltaY === 0)) {
                return;
            }

            if (!this.isInViewport(from) && !this.isInViewport(to)) {
                return;
            }

            let result;

            try {
                result = this.listAnimation({
                    element: el,
                    from,
                    to,
                    deltaX,
                    deltaY,
                    transform: getComputedStyle(el).transform,
                    duration: this.animationDuration
                });
            } catch (error) {
                console.error('[SimpleDragAndDrop] animation function failed.', error);
                return;
            }

            if (!result) {
                return;
            }

            const keyframes = Array.isArray(result) ? result : result.keyframes;
            const options = Array.isArray(result) ? undefined : result.options;

            this.track(el, el.animate(keyframes, {
                duration: this.animationDuration,
                easing: 'ease',
                ...options
            }));
        });
    };
}

// Keyboard support shared by NevsSelect and NevsMultipleSelect.
//
// The closed field is a <div>, and the filter input lives in the dropdown that is teleported to <body>, so on
// their own neither is in the tab order. With this mixin the field takes focus (tabindex), opening the
// dropdown and putting the cursor in the filter, so a user tabbing through a form can type straight away:
//   - ArrowDown / ArrowUp move a highlighted option, Enter picks it, Escape closes;
//   - Tab / Shift+Tab pick the highlighted option (single select only) and go on to the next / previous field.
// Typing a filter highlights the first match, so "type, Tab" picks it. Tab is handled here rather than left
// to the browser because the filter input sits at the end of the document, not next to the field.
//
// The component provides: showDropdown, filteredOptions, search, $refs.fieldContent, $refs.searchField,
// toggleDropdown() and selectOption(option); and sets `keyboardClosesOnSelect` (true for a single select).
export default {
    data() {
        return {
            highlightIndex: -1,
            // Set while focus is put back on the field after the dropdown closes, so that does not reopen it.
            refocusing: false
        }
    },
    watch: {
        search() {
            this.highlightIndex = this.search !== '' && this.filteredOptions.length > 0 ? 0 : -1;
        },
        showDropdown() {
            this.highlightIndex = -1;
        }
    },
    methods: {
        // Focus that arrives by keyboard opens the dropdown. A mouse press never focuses the field (its
        // mousedown is prevented), so a click keeps doing what it always did.
        onFieldFocus() {
            if (this.refocusing || this.showDropdown || this.readonly) return;
            this.dropdownClick();
        },
        // Closing on blur of the filter. Only ever closes: by the time it fires, a key may have closed it already.
        closeDropdown() {
            if (this.showDropdown) this.toggleDropdown();
        },
        onSearchKeydown(event) {
            let count = this.filteredOptions.length;
            switch (event.key) {
                case 'ArrowDown':
                    event.preventDefault();
                    if (count > 0) this.highlight(Math.min(this.highlightIndex + 1, count - 1));
                    break;
                case 'ArrowUp':
                    event.preventDefault();
                    if (count > 0) this.highlight(Math.max(this.highlightIndex - 1, 0));
                    break;
                case 'Enter':
                    event.preventDefault();
                    if (this.highlightIndex >= 0 && this.highlightIndex < count) {
                        this.selectOption(this.filteredOptions[this.highlightIndex]);
                        if (this.keyboardClosesOnSelect) this.closeAndRefocus();
                    }
                    break;
                case 'Escape':
                    event.preventDefault();
                    this.closeAndRefocus();
                    break;
                case 'Tab':
                    event.preventDefault();
                    if (this.keyboardClosesOnSelect && this.highlightIndex >= 0 && this.highlightIndex < count) {
                        this.selectOption(this.filteredOptions[this.highlightIndex]);
                    }
                    this.closeDropdown();
                    this.focusSibling(event.shiftKey ? -1 : 1);
                    break;
            }
        },
        highlight(index) {
            this.highlightIndex = index;
            this.$nextTick(() => {
                let frame = this.$refs.searchField ? this.$refs.searchField.closest('.nevs-dropdown-frame') : null;
                let option = frame ? frame.querySelectorAll('.nevs-dropdown-option')[index] : null;
                if (option) option.scrollIntoView({block: 'nearest'});
            });
        },
        closeAndRefocus() {
            this.closeDropdown();
            this.refocusing = true;
            if (this.$refs.fieldContent) this.$refs.fieldContent.focus();
            this.$nextTick(() => {
                this.refocusing = false;
            });
        },
        // The next (or previous) field of the page in tab order, counted from this field - not from the filter
        // input, which lives elsewhere in the document.
        focusSibling(direction) {
            let field = this.$refs.fieldContent;
            if (!field) return;
            let focusable = Array.from(document.querySelectorAll(
                'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), '
                + 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
            )).filter(el => el === field || (el.offsetParent !== null && !el.closest('.nevs-dropdown-frame')
                && el.tabIndex >= 0));
            let index = focusable.indexOf(field);
            let target = index < 0 ? null : focusable[index + direction];
            if (target) {
                target.focus();
            } else {
                this.refocusing = true;
                field.focus();
                this.$nextTick(() => {
                    this.refocusing = false;
                });
            }
        }
    }
}

<template>
    <div v-if="maintenance" class="maintenance-screen">
        <i class="fa-solid fa-screwdriver-wrench maintenance-icon"></i>
        <h1>{{ $LANG.Get('labels.maintenanceTitle') }}</h1>
        <p>{{ $LANG.Get('labels.maintenanceMessage') }}</p>
    </div>
    <div v-else-if="sessionCheckDone" class="app-container">
        <NevsLoader v-if="$store.state.loaderCount > 0"></NevsLoader>
        <NevsNotification></NevsNotification>
        <NevsPopup></NevsPopup>
        <LoginForm :postLogin="setupMenu" v-if="$store.state.user === null"></LoginForm>
        <template v-if="$store.state.user !== null">
            <Transition name="main-menu">
                <NevsMainMenu v-show="showMenu" :items="menu.items" :logo="menu.logo"
                              @toggleMenu="showMenu=!showMenu"></NevsMainMenu>
            </Transition>
            <NevsTopBar :breadcrumbs="$store.state.breadcrumbs" :buttons="topBarButtons"
                        @toggleMenu="showMenu=!showMenu"></NevsTopBar>
            <div class="nevs-main-content">
                <div v-if="maintenanceDate !== null" class="maintenance-planned-warning">
                    {{ maintenancePlannedText }}
                </div>
                <RouterView></RouterView>
            </div>
        </template>
    </div>
</template>

<script>

import NevsLoader from "@/components/nevs/NevsLoader.vue";
import NevsNotification from "@/components/nevs/NevsNotification.vue";
import NevsPopup from "@/components/nevs/NevsPopup.vue";
import LoginForm from "@/components/general/LoginForm.vue";
import NevsMainMenu from "@/components/nevs/NevsMainMenu.vue";
import NevsTopBar from "@/components/nevs/NevsTopBar.vue";
// The same file the API reports from public/version and public/heartbeat, baked into the bundle at build time,
// so every window knows which version it is running itself.
import BundledVersion from "../api/App/version.json";

// A version mismatch reloads at most once per this many ms per tab. If the server is ahead of the bundle it
// serves (backend uploaded before the frontend, or a build made before the version bump), the reload can't
// fix the mismatch; this keeps that from turning into a reload loop, while still retrying until it is fixed.
const VERSION_RELOAD_INTERVAL = 5 * 60 * 1000;
const VERSION_RELOAD_KEY = 'nevs_version_reload';

export default {
    name: 'App',
    components: {
        NevsMainMenu,
        NevsTopBar,
        LoginForm,
        NevsPopup,
        NevsNotification,
        NevsLoader
    },
    data() {
        return {
            maintenance: false,
            maintenanceDate: null,
            maintenanceTime: null,
            maintenanceHours: null,
            showMenu: true,
            sessionCheckDone: false,
            menu: {
                logo: 'https://placehold.co/250x100',
                items: []
            },
            topBarButtons: [
                {
                    icon: '<i class="fa-solid fa-right-from-bracket"></i>',
                    tooltip: this.$LANG.Get('tooltips.logout'),
                    action: () => {
                        let vm = this;
                        this.$API.APICall('post', 'logout', {}, (data, success) => {
                            if (success) {
                                vm.$store.commit('setUser', null);
                            } else {
                                vm.$LOCAL_BUS.TriggerEvent('popup', {
                                    text: vm.$LANG.Get('alerts.serverError'),
                                    type: 'alert'
                                });
                            }
                        });
                    }
                },
                {
                    icon: '<i class="fa-solid fa-user"></i>',
                    tooltip: this.$LANG.Get('tooltips.myProfile'),
                    action: () => {
                        this.$router.push('/users/' + this.$store.state.user.id);
                    }
                }
            ]
        }
    },
    computed: {
        maintenancePlannedText() {
            if (this.maintenanceDate === null) return '';
            const dateParts = this.maintenanceDate.split('-');
            const formattedDate = `${parseInt(dateParts[2])}.${parseInt(dateParts[1])}.${dateParts[0]}.`;
            const formattedTime = this.maintenanceTime ? this.maintenanceTime.substring(0, 5) : '';
            return this.$LANG.Get('labels.maintenancePlanned')
                .replace('%date%', formattedDate)
                .replace('%time%', formattedTime)
                .replace('%hours%', this.maintenanceHours);
        }
    },
    methods: {
        resolveWindowResize() {
            this.showMenu = window.innerWidth >= 800;
        },
        setupMenu() {
            this.menu.items = [];
            this.menu.items.push({
                id: 'home',
                label: this.$LANG.Get('modules.home'),
                link: '/',
                icon: '<i class="fa-solid fa-house"></i>',
                children: []
            });
            if (this.$store.state.user.permissions.includes('MANAGE_USERS')) {
                this.menu.items.push({
                    id: 'users',
                    label: this.$LANG.Get('modules.users'),
                    link: '/users',
                    icon: '<i class="fa-solid fa-users"></i>',
                    children: []
                });
            }
        },
        // Reloads when the server runs a different version than the bundle in this window.
        checkVersion(serverVersion) {
            if (String(serverVersion) === String(BundledVersion.version)) return;
            let lastReload = parseInt(sessionStorage.getItem(VERSION_RELOAD_KEY) ?? '0', 10);
            if (Date.now() - lastReload < VERSION_RELOAD_INTERVAL) return;
            sessionStorage.setItem(VERSION_RELOAD_KEY, String(Date.now()));
            window.location.reload();
        },
        // Every 30 s and whenever the window becomes visible again: session, maintenance and version check.
        heartbeat() {
            let vm = this;
            this.$API.APICall('get', 'public/heartbeat', {}, (data, success) => {
                if (!success) {
                    if (data && data.error === 'maintenance in progress') {
                        vm.maintenance = true;
                    }
                    return;
                }
                vm.maintenance = false;
                vm.maintenanceDate = data.maintenance_date ?? null;
                vm.maintenanceTime = data.maintenance_time ?? null;
                vm.maintenanceHours = data.maintenance_hours ?? null;
                if (vm.$store.state.user !== null && !data.logged_in) {
                    vm.$store.commit('setUser', null);
                }
                // For logged-out windows too, so a login screen left open over a deploy doesn't stay on the old bundle.
                vm.checkVersion(data.version);
            }, false);
        },
        // A hidden tab's timers are throttled (frozen on mobile, stopped while a laptop sleeps), so check right
        // away when it comes back instead of letting the user act on an old bundle until the next heartbeat.
        resolveVisibilityChange() {
            if (document.visibilityState === 'visible') {
                this.heartbeat();
            }
        }
    },
    mounted() {
        window.addEventListener('resize', this.resolveWindowResize);
        this.resolveWindowResize();
        let vm = this;
        // Windows still running a bundle from before this change compare the server version with this shared cookie.
        // Clearing it makes each of them see a mismatch and reload into this bundle, instead of only the first one.
        // Can be removed once no such bundles are left open.
        this.$HELPERS.SetCookie('nevs_version', '', -1);
        this.$API.APICall('get', 'public/version', {}, (data, success) => {
            if (!success) {
                if (data && data.error === 'maintenance in progress') {
                    vm.maintenance = true;
                }
                return;
            }
            vm.maintenanceDate = data.maintenance_date ?? null;
            vm.maintenanceTime = data.maintenance_time ?? null;
            vm.maintenanceHours = data.maintenance_hours ?? null;
            vm.checkVersion(data.version);
        });
        this.$API.APICall('get', 'session', {}, (data, success) => {
            if (success) {
                // Before setUser, which is what puts the menu on screen: it reads its stored state as it is created.
                vm.$store.commit('setUserData', data.user_data);
                vm.$store.commit('setUser', data.user);
                vm.$store.commit('setLocale', data.user.locale);
                vm.$nextTick(() => {
                    this.setupMenu();
                });
            } else {
                vm.$store.commit('setLocale', vm.$store.state.settings.LOCALE);
            }
            vm.$nextTick(() => {
                vm.sessionCheckDone = true;
            });
        }, false);
        setInterval(() => {
            vm.heartbeat();
        }, 30000);
        document.addEventListener('visibilitychange', this.resolveVisibilityChange);
    },
    unmounted() {
        document.removeEventListener('visibilitychange', this.resolveVisibilityChange);
    }
}

</script>

<style scoped>
.maintenance-screen {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100vh;
    background: #f4f6f8;
    text-align: center;
    padding: 20px;
}

.maintenance-icon {
    font-size: 80px;
    color: #999;
    margin-bottom: 30px;
}

.maintenance-screen h1 {
    font-size: 28px;
    color: #444;
    margin-bottom: 15px;
    font-weight: 600;
}

.maintenance-screen p {
    font-size: 16px;
    color: #777;
    max-width: 480px;
    line-height: 1.6;
}

.maintenance-planned-warning {
    margin: 10px;
    background: #F88379;
    padding: 10px;
    color: black;
    border-radius: 10px;
}

/* Every grid in the app, from here rather than from each module: the routed views render inside elements that
   carry this component's scope attribute, so :deep reaches their tables however deep they sit.
   NevsActions renders a whole NevsField, so an actions cell stacks the table's cell padding on the field's own
   padding on the padding inside the control - about twice the height of the plain text cells beside it, and a
   row takes its tallest cell. Trimmed so the actions column stops setting the row height on its own. */
:deep(.nevs-table-actions) {
    padding-top: 4px;
    padding-bottom: 4px;
}

:deep(.nevs-table-actions .nevs-field) {
    padding: 0;
}

/* Vertical only: the trigger would look cramped without its horizontal padding. */
:deep(.nevs-table-actions .nevs-field-content) {
    padding-top: 5px;
    padding-bottom: 5px;
}
</style>

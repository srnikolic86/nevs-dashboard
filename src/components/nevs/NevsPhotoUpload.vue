<template>
    <div :class="{'nevs-photo-upload': true, 'has-image': hasImage, 'uploading': uploadInProgress}" :style="sizeStyle">
        <input ref="fileInput" :accept="accepted" class="nevs-photo-upload-input" type="file" @change="fileChange"/>

        <img v-show="hasImage" :src="hasImage ? fileData.link : undefined" alt="" class="nevs-photo-upload-image"/>
        <span v-show="!hasImage" class="nevs-photo-upload-placeholder">
            <i class="fa-solid fa-user"></i>
        </span>

        <div class="nevs-photo-upload-overlay">
            <span v-show="uploadInProgress" class="nevs-photo-upload-spinner">
                <i class="fa-solid fa-spinner fa-spin"></i>
            </span>
            <span v-show="!uploadInProgress"
                  :title="hasImage ? $LANG.Get('tooltips.changePhoto') : $LANG.Get('tooltips.uploadPhoto')"
                  class="nevs-photo-upload-button" @click="uploadClick">
                <i class="fa-solid fa-upload"></i>
            </span>
            <span v-show="!uploadInProgress && camera && cameraAvailable" :title="$LANG.Get('tooltips.takePhoto')"
                  class="nevs-photo-upload-button" @click="cameraClick">
                <i class="fa-solid fa-camera"></i>
            </span>
            <span v-show="!uploadInProgress && hasImage" :title="$LANG.Get('tooltips.delete')"
                  class="nevs-photo-upload-button nevs-photo-upload-button-delete" @click="deleteClick">
                <i class="fa-solid fa-trash"></i>
            </span>
        </div>

        <!-- Webcam capture (camera prop). Teleported to the body: the avatar clips everything inside its circle. -->
        <Teleport to="body">
            <div v-if="cameraOpen" class="nevs-popup-container">
                <div class="nevs-popup nevs-photo-camera">
                    <div class="nevs-photo-camera-view">
                        <video ref="video" v-show="cameraReady" autoplay muted playsinline class="nevs-photo-camera-video"></video>
                        <div v-if="cameraError !== ''" class="nevs-photo-camera-message">{{ cameraError }}</div>
                        <div v-else-if="!cameraReady" class="nevs-photo-camera-message">
                            <i class="fa-solid fa-spinner fa-spin"></i>
                        </div>
                    </div>
                    <div class="nevs-photo-camera-buttons">
                        <span v-if="cameraReady">
                            <NevsButton class="success" @click="captureClick">
                                <i class="fa-solid fa-camera"></i> {{ $LANG.Get('buttons.capturePhoto') }}
                            </NevsButton>
                        </span>
                        <NevsButton class="error" @click="closeCamera">
                            <i class="fa-solid fa-xmark"></i> {{ $LANG.Get('buttons.cancel') }}
                        </NevsButton>
                    </div>
                </div>
            </div>
        </Teleport>
    </div>
</template>

<script>
import NevsButton from "@/components/nevs/NevsButton.vue";

export default {
    name: "NevsPhotoUpload",
    components: {NevsButton},
    props: {
        // Shows a second button that takes the photo with the device's camera (webcam) instead of uploading a file.
        // The button only shows while the browser reports a camera; it only allows camera access on HTTPS (or localhost).
        camera: {
            type: Boolean,
            default: false
        },
        size: {
            type: String,
            default: '120px'
        },
        accept: {
            type: String,
            default: 'image/*'
        },
        modelValue: Object
    },
    emits: [
        'update:modelValue'
    ],
    data() {
        return {
            fileData: {
                name: '',
                link: '',
                id: 0
            },
            uploadInProgress: false,
            accepted: 'image/*',
            cameraOpen: false,
            cameraReady: false,
            cameraError: '',
            cameraStream: null,
            // Whether the browser reports a camera (see detectCamera); hides the camera button when it doesn't.
            cameraAvailable: false
        }
    },
    computed: {
        hasImage() {
            return !!(this.fileData && this.fileData.id && this.fileData.link);
        },
        sizeStyle() {
            return {width: this.size, height: this.size};
        }
    },
    watch: {
        modelValue() {
            if (JSON.stringify(this.fileData) !== JSON.stringify(this.modelValue)) {
                this.fileData = this.modelValue;
            }
        },
        fileData() {
            this.$emit('update:modelValue', this.fileData);
        },
        camera() {
            this.watchCameraDevices();
        }
    },
    methods: {
        uploadClick() {
            this.$refs.fileInput.click();
        },
        fileChange() {
            this.uploadFile(this.$refs.fileInput.files[0]);
        },
        // A chosen file and a camera capture are uploaded the same way.
        uploadFile(file) {
            this.uploadInProgress = true;
            let vm = this;
            this.$API.APIUpload(file, data => {
                vm.uploadInProgress = false;
                if (vm.$refs.fileInput) {
                    vm.$refs.fileInput.value = '';
                }
                if (data && data['success']) {
                    vm.fileData = data['file'];
                }
            });
        },
        // Checks whether there is a camera at all. enumerateDevices does not ask for permission; without it the
        // devices have no labels, but their kind is still reported. No camera API (a page not on HTTPS) counts as none.
        detectCamera() {
            let mediaDevices = navigator.mediaDevices;
            if (!mediaDevices || !mediaDevices.getUserMedia || !mediaDevices.enumerateDevices) {
                this.cameraAvailable = false;
                return;
            }
            let vm = this;
            mediaDevices.enumerateDevices()
                .then((devices) => {
                    vm.cameraAvailable = devices.some((device) => device.kind === 'videoinput');
                })
                .catch(() => {
                    vm.cameraAvailable = false;
                });
        },
        // While the camera prop is on, follows cameras being plugged in or out (the devicechange event).
        watchCameraDevices() {
            let mediaDevices = navigator.mediaDevices;
            if (mediaDevices && mediaDevices.removeEventListener) {
                mediaDevices.removeEventListener('devicechange', this.detectCamera);
            }
            if (!this.camera) {
                this.cameraAvailable = false;
                return;
            }
            if (mediaDevices && mediaDevices.addEventListener) {
                mediaDevices.addEventListener('devicechange', this.detectCamera);
            }
            this.detectCamera();
        },
        cameraClick() {
            this.cameraOpen = true;
            this.cameraReady = false;
            this.cameraError = '';
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                // No camera API at all - typically a page not served over HTTPS.
                this.cameraError = this.$LANG.Get('labels.cameraUnavailable');
                return;
            }
            let vm = this;
            navigator.mediaDevices.getUserMedia({video: {width: {ideal: 1280}, height: {ideal: 720}}, audio: false})
                .then((stream) => {
                    // Closed while the browser was still asking for permission: release the camera right away.
                    if (!vm.cameraOpen) {
                        stream.getTracks().forEach((track) => track.stop());
                        return;
                    }
                    vm.cameraStream = stream;
                    vm.$nextTick(() => {
                        let video = vm.$refs.video;
                        if (!video) return;
                        video.srcObject = stream;
                        video.onloadedmetadata = () => {
                            vm.cameraReady = true;
                        };
                    });
                })
                .catch((error) => {
                    vm.cameraError = (error && error.name === 'NotAllowedError')
                        ? vm.$LANG.Get('labels.cameraDenied')
                        : vm.$LANG.Get('labels.cameraUnavailable');
                });
        },
        // Takes the current frame as a JPEG and uploads it like a chosen file.
        captureClick() {
            let video = this.$refs.video;
            if (!video || !video.videoWidth) return;
            let canvas = document.createElement('canvas');
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
            let vm = this;
            canvas.toBlob((blob) => {
                vm.closeCamera();
                if (blob) {
                    vm.uploadFile(new File([blob], 'photo-' + Date.now() + '.jpg', {type: 'image/jpeg'}));
                }
            }, 'image/jpeg', 0.9);
        },
        // Stops the camera (its light goes off) and closes the capture popup.
        closeCamera() {
            if (this.cameraStream !== null) {
                this.cameraStream.getTracks().forEach((track) => track.stop());
                this.cameraStream = null;
            }
            this.cameraOpen = false;
            this.cameraReady = false;
        },
        deleteClick() {
            let vm = this;
            this.$LOCAL_BUS.TriggerEvent('popup', {
                type: 'confirm', text: this.$LANG.Get('alerts.fileDeletionQuestion'), callback: (response) => {
                    if (response) {
                        vm.fileData = {
                            name: '',
                            link: '',
                            id: 0
                        };
                    }
                }
            });
        }
    },
    beforeUnmount() {
        this.closeCamera();
        if (navigator.mediaDevices && navigator.mediaDevices.removeEventListener) {
            navigator.mediaDevices.removeEventListener('devicechange', this.detectCamera);
        }
    },
    mounted() {
        if (this.accept !== undefined) {
            this.accepted = this.accept;
        }
        if (this.modelValue !== undefined) {
            this.fileData = this.modelValue;
        }
        this.watchCameraDevices();
    }
}
</script>

<style scoped lang="scss">
@use '../../scss/nevs/vars' as *;

.nevs-photo-upload {
    position: relative;
    flex: 0 0 auto;
    border-radius: 50%;
    overflow: hidden;
    background: $sand-100;
    border: 2px solid $sand-300;
    display: flex;
    align-items: center;
    justify-content: center;
}

.nevs-photo-upload-input {
    display: none;
}

.nevs-photo-upload-image {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.nevs-photo-upload-placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 46px;
    color: $ink-muted;
}

.nevs-photo-upload-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    background: rgba(0, 0, 0, 0.45);
    opacity: 0;
    transition: opacity 0.15s ease;
}

// When there is no image yet, keep the controls visible so the affordance is obvious.
.nevs-photo-upload:not(.has-image) .nevs-photo-upload-overlay {
    background: transparent;
    opacity: 1;
    align-items: flex-end;
    padding-bottom: 8px;
}

.nevs-photo-upload:hover .nevs-photo-upload-overlay {
    opacity: 1;
}

// While uploading, cover the avatar with a scrim and the centred spinner,
// regardless of hover state.
.nevs-photo-upload.uploading .nevs-photo-upload-overlay {
    opacity: 1;
    background: rgba(0, 0, 0, 0.45);
    align-items: center;
    padding-bottom: 0;
}

.nevs-photo-upload-button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: $white;
    color: $ink-strong;
    font-size: 14px;
    cursor: pointer;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    transition: background 0.12s ease, color 0.12s ease;
}

.nevs-photo-upload-button:hover {
    background: $primary;
    color: $white;
}

.nevs-photo-upload-button-delete:hover {
    background: $danger;
    color: $white;
}

.nevs-photo-camera {
    padding: 15px;
}

.nevs-photo-camera-view {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 200px;
    background: #000;
    border-radius: 5px;
    overflow: hidden;
}

// The preview is mirrored, like looking into a mirror; the captured photo is not.
.nevs-photo-camera-video {
    width: 100%;
    display: block;
    transform: scaleX(-1);
}

.nevs-photo-camera-message {
    color: $white;
    padding: 20px;
    text-align: center;
    font-size: 14px;
}

.nevs-photo-camera-buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
}

.nevs-photo-upload-spinner {
    display: flex;
    align-items: center;
    justify-content: center;
    color: $white;
    font-size: 22px;
}
</style>

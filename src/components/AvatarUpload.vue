<template>
  <div class="avatar-upload">
    <div class="avatar-show">
      <template v-if="localFile">
        <img :src="localFile" />
      </template>
      <template v-else>
        <img :src="`${modelValue.qqAvatar}`" v-if="modelValue && modelValue.qqAvatar" />
        <img :src="`${avatarUrl}${modelValue?.userId || ''}?${timestamp}`" v-else />
      </template>
    </div>
    <div class="select-btn">
      <input ref="fileInputRef" type="file" accept=".png,.PNG,.jpg,.JPG,.jpeg,.gif,.GIF,.bmp,.BMP" style="display: none"
        @change="handleFileChange" />
      <el-button type="primary" @click="triggerSelectFile">选择</el-button>
    </div>
  </div>
</template>
<script>
export default {
  name: 'AvatarUpload'
}
</script>
<script setup>
import { ref } from 'vue'
import { useGlobalSetting } from '@/hooks/setting'

const globalSetting = useGlobalSetting()
const avatarUrl = globalSetting.urlPrefix + globalSetting.avatarUrl
const props = defineProps({
  modelValue: {
    type: Object,
    default: null
  }
})

const timestamp = ref(new Date())
const localFile = ref(null)
const fileInputRef = ref(null)
const emit = defineEmits()
const triggerSelectFile = () => {
  fileInputRef.value?.click()
}

const handleFileChange = (e) => {
  const file = e.target.files?.[0]
  if (!file) return

  let img = new FileReader()
  img.readAsDataURL(file)
  img.onload = ({ target }) => {
    localFile.value = target.result
  }
  emit('update:modelValue', file)

  // 清空 input，允许重复选择同一文件
  e.target.value = ''
}
</script>
<style lang="scss">
.avatar-upload {
  display: flex;
  justify-content: center;
  align-items: end;

  .avatar-show {
    background-color: rgb(245, 245, 245);
    width: 120px;
    height: 120px;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    position: relative;

    .iconfont {
      font-size: 50px;
      color: #ddd;
    }

    img {
      width: 100%;
      height: 100%;
    }

    .op {
      position: absolute;
      color: #0e8aef;
      top: 80px;
    }
  }

  .select-btn {
    margin-left: 10px;
    vertical-align: bottom;
  }
}
</style>

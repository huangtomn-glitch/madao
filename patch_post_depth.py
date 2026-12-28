p = 'src/post.js'
s = open(p).read()
# sceneRT 挂 depthTexture，供 final 用（可选）。真正问题是：readRenderTargetPixels 读的是 before-post 还是 after？
print('sceneRT depthTexture:', 'depthTexture' in s)
print(s[s.index('const sceneRT'):s.index('const sceneRT')+400])

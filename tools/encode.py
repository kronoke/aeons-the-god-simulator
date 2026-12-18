"""Encode the captured in-engine frames and original game score as a local MP4."""
import json
from fractions import Fraction
from pathlib import Path
import av

folder=Path(__file__).resolve().parent.parent/"preview"/"Footage"
frames=folder/"frames"
meta=json.loads((frames/"render.json").read_text())
fps, width, height=meta["fps"],meta["width"],meta["height"]
output=folder/"Aeons-full.mp4"
total=fps*meta["seconds"]
rate=48000
n=rate//fps
assert n*fps==rate
assert len(list(frames.glob("*.jpg")))==total
sound=(folder/"score.pcm").read_bytes()
assert len(sound)==2*n*total
jpg=av.CodecContext.create("mjpeg","r")
with av.open(str(output),mode="w",options={"movflags":"+faststart"}) as mp4:
    mp4.metadata["title"]="Aeons: The God Simulator"
    mp4.metadata["comment"]="Captured in Aeons. Selected moments from universe 16."
    vid=mp4.add_stream("libx264", rate=fps)
    vid.width,vid.height=width,height
    vid.pix_fmt="yuvj420p"
    vid.codec_context.color_range=2
    vid.codec_context.colorspace=5
    vid.options={"crf":"17","preset":"medium","maxrate":"9000k","bufsize":"18000k","x264-params":"fullrange=on:colormatrix=bt470bg"}
    vid.codec_context.thread_count=6
    snd=mp4.add_stream("aac",rate=rate)
    snd.layout="mono"
    snd.bit_rate=160000
    for i in range(total):
        raw=(frames/("%05d.jpg"%i)).read_bytes()
        pictures=jpg.decode(av.Packet(raw))
        assert len(pictures)==1 and (pictures[0].width,pictures[0].height)==(width,height)
        frame=pictures[0]
        frame.pts=i
        frame.time_base=Fraction(1,fps)
        for packet in vid.encode(frame):
            mp4.mux(packet)
        samples=av.AudioFrame(format="s16",layout="mono",samples=n)
        samples.planes[0].update(sound[i*2*n:(i+1)*2*n])
        samples.sample_rate=rate
        samples.pts=i*n
        samples.time_base=Fraction(1,rate)
        for packet in snd.encode(samples):
            mp4.mux(packet)
        if i%240==0:
            print("Encoded",i//fps,"of",meta["seconds"],"seconds",flush=True)
    for stream in [vid,snd]:
        for packet in stream.encode():
            mp4.mux(packet)
with av.open(str(output)) as check:
    a,v=check.streams.audio[0],check.streams.video[0]
    assert (v.width,v.height,v.average_rate)==(width,height,fps)
    assert v.codec_context.color_range==2 and v.codec_context.colorspace==5
    assert (v.codec_context.name,a.codec_context.name)==("h264","aac")
    assert abs(float(check.duration/av.time_base)-meta["seconds"])<.05
    rendered,samples=0,0
    for media in check.decode():
        if isinstance(media,av.VideoFrame):
            assert abs(media.time-rendered/fps)<.0001
            rendered+=1
        else:
            samples+=media.samples
    assert rendered==total
    assert abs(samples-rate*meta["seconds"])<=1024
    print("Verified",rendered,"video frames,",samples,"decoded audio samples,",output.stat().st_size,"bytes")

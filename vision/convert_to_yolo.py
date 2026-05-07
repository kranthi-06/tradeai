import os
import cv2
import glob
import shutil

def convert_annotations(split_name, src_dir, dest_dir):
    print(f"Processing {split_name}...")
    
    # Create YOLOv8 directories
    images_dir = os.path.join(dest_dir, split_name, 'images')
    labels_dir = os.path.join(dest_dir, split_name, 'labels')
    os.makedirs(images_dir, exist_ok=True)
    os.makedirs(labels_dir, exist_ok=True)
    
    annotations_file = os.path.join(src_dir, split_name, '_annotations.txt')
    if not os.path.exists(annotations_file):
        print(f"Warning: {annotations_file} not found. Skipping.")
        return

    # Read annotations
    with open(annotations_file, 'r') as f:
        lines = f.readlines()
        
    for line in lines:
        parts = line.strip().split(' ')
        if len(parts) == 0 or not parts[0]:
            continue
            
        filename = parts[0]
        img_path = os.path.join(src_dir, split_name, filename)
        
        if not os.path.exists(img_path):
            print(f"Warning: Image {img_path} not found.")
            continue
            
        # Get image dimensions for normalization
        img = cv2.imread(img_path)
        if img is None:
            print(f"Warning: Could not read image {img_path}.")
            continue
            
        height, width = img.shape[:2]
        
        # Copy image to YOLOv8 images dir
        shutil.copy(img_path, os.path.join(images_dir, filename))
        
        # Parse bounding boxes and write to label file
        label_filename = os.path.splitext(filename)[0] + '.txt'
        label_path = os.path.join(labels_dir, label_filename)
        
        with open(label_path, 'w') as lf:
            # A line can have multiple boxes: filename x1,y1,x2,y2,class_id x1,y1,x2,y2,class_id ...
            for box_str in parts[1:]:
                if not box_str:
                    continue
                    
                coords = box_str.split(',')
                if len(coords) >= 5:
                    x_min = float(coords[0])
                    y_min = float(coords[1])
                    x_max = float(coords[2])
                    y_max = float(coords[3])
                    class_id = int(coords[4])
                    
                    # Convert to YOLO format (normalized center_x, center_y, width, height)
                    x_center = ((x_min + x_max) / 2) / width
                    y_center = ((y_min + y_max) / 2) / height
                    w = (x_max - x_min) / width
                    h = (y_max - y_min) / height
                    
                    # Clamp values between 0 and 1
                    x_center = max(0.0, min(1.0, x_center))
                    y_center = max(0.0, min(1.0, y_center))
                    w = max(0.0, min(1.0, w))
                    h = max(0.0, min(1.0, h))
                    
                    lf.write(f"{class_id} {x_center:.6f} {y_center:.6f} {w:.6f} {h:.6f}\n")

if __name__ == "__main__":
    base_src = r"f:\kranthi\tradeai\vision\dataset"
    base_dest = r"f:\kranthi\tradeai\vision\yolov8_dataset"
    
    convert_annotations("train", base_src, base_dest)
    convert_annotations("valid", base_src, base_dest)
    convert_annotations("test", base_src, base_dest)
    
    # Create data.yaml
    yaml_content = f"""path: {base_dest}
train: train/images
val: valid/images
test: test/images

nc: 6
names: ['Bearish Engulfing', 'Bearish Insidebar', 'Bullish Engulfing', 'Bullish Insidebar', 'Hammer', 'Inverted_Hammer']
"""
    with open(os.path.join(base_dest, 'data.yaml'), 'w') as f:
        f.write(yaml_content)
        
    print(f"Dataset converted successfully to {base_dest} and data.yaml created.")
